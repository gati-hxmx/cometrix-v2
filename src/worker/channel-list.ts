import { execFile } from "node:child_process";
import { LIST_SIZE, type Listed } from "../lib/channel-follow";
import type { Lister } from "../lib/channel-follow-db";

/** 登録したチャンネルの新しい配信を読む（#73）。読めなかったら null（次の見回りでまた試す） */

type FetchLike = typeof fetch;
const TIMEOUT_MS = 60_000;

/** yt-dlp に配信タブの新しい順の一覧を出させる（中身は落とさない） */
export function channelListArgs(ucId: string): string[] {
  return [
    "--flat-playlist",
    "--playlist-end",
    String(LIST_SIZE),
    "--print",
    "%(id)s\t%(live_status)s",
    `https://www.youtube.com/channel/${ucId}/streams`,
  ];
}

/** 「動画 ID<TAB>live_status」の行を読む。ライブ中・予定・終わった直後の処理中は ended にしない */
export function parseChannelList(stdout: string): Listed[] {
  const out: Listed[] = [];
  for (const line of stdout.split("\n")) {
    const [id, status = ""] = line.trim().split("\t");
    if (!/^[\w-]{11}$/.test(id ?? "")) continue;
    out.push({
      videoId: id,
      url: `https://www.youtube.com/watch?v=${id}`,
      ended: !["is_live", "is_upcoming", "post_live"].includes(status),
    });
  }
  return out;
}

export function youtubeLister(bin = process.env.YT_DLP_PATH ?? "yt-dlp"): Lister {
  return (channelId) => {
    const m = /^youtube:(UC[\w-]{10,40})$/.exec(channelId);
    if (!m) return Promise.resolve(null);
    return new Promise((resolve) => {
      execFile(
        bin,
        channelListArgs(m[1]),
        { timeout: TIMEOUT_MS, maxBuffer: 1024 * 1024 },
        (err, stdout) => resolve(err ? null : parseChannelList(stdout)),
      );
    });
  };
}

type HelixArchive = { id?: string; url?: string };

/**
 * Twitch：Helix の配信のアーカイブ（新しい順）。ライブ中は、いちばん新しいアーカイブがまだ伸びているので ended にしない。
 * TWITCH_CLIENT_ID・TWITCH_CLIENT_SECRET が無ければ読めない（null）。
 */
export function twitchLister(
  env: Record<string, string | undefined> = process.env,
  f: FetchLike = fetch,
): Lister {
  return async (channelId) => {
    const m = /^twitch:(\d{1,20})$/.exec(channelId);
    const id = env.TWITCH_CLIENT_ID;
    const secret = env.TWITCH_CLIENT_SECRET;
    if (!m || !id || !secret) return null;
    try {
      const t = await f("https://id.twitch.tv/oauth2/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: id,
          client_secret: secret,
          grant_type: "client_credentials",
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!t.ok) return null;
      const { access_token } = (await t.json()) as { access_token?: string };
      if (!access_token) return null;
      const headers = { "Client-Id": id, Authorization: `Bearer ${access_token}` };
      const q = new URLSearchParams({ user_id: m[1], type: "archive", first: String(LIST_SIZE) });
      const [v, s] = await Promise.all([
        f(`https://api.twitch.tv/helix/videos?${q}`, {
          headers,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        }),
        f(`https://api.twitch.tv/helix/streams?user_id=${m[1]}`, {
          headers,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        }),
      ]);
      if (!v.ok || !s.ok) return null;
      const videos = ((await v.json()) as { data?: HelixArchive[] }).data ?? [];
      const live = (((await s.json()) as { data?: unknown[] }).data ?? []).length > 0;
      return parseTwitchArchives(videos, live);
    } catch {
      return null;
    }
  };
}

export function parseTwitchArchives(videos: HelixArchive[], live: boolean): Listed[] {
  return videos
    .filter((v) => typeof v.id === "string" && /^\d{1,20}$/.test(v.id))
    .map((v, i) => ({
      videoId: v.id as string,
      url: `https://www.twitch.tv/videos/${v.id}`,
      ended: !(live && i === 0),
    }));
}

/** 置き場ごとの読み方 */
export function channelLister(): Lister {
  const yt = youtubeLister();
  const tw = twitchLister();
  return (channelId) => (channelId.startsWith("twitch:") ? tw(channelId) : yt(channelId));
}
