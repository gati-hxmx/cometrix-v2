import { connect } from "../db/client";
import { checkChannel, dueChannels } from "../lib/channel-follow-db";
import { parsePurgeDays, purgeStale } from "../lib/purge";
import { channelLister } from "./channel-list";
import { type ChatFetcher, fetchWithYtDlp } from "./fetch-chat";
import { pickInterval } from "./interval";
import { processNext, reapStale } from "./process";
import { fetchWithTwitch } from "./twitch-chat";

const fetchChat: ChatFetcher = (videoId, url, platform, onProgress, resume) =>
  platform === "twitch"
    ? fetchWithTwitch(videoId, url, platform, onProgress, resume)
    : // yt-dlp はライブチャットの続きから取れないので、続きの口は渡さない（毎回最初から。#47）。
      fetchWithYtDlp(videoId, url, platform, onProgress);

// ジョブ表を見に行き、queued を1件ずつ処理する。待ちがなければ間隔を延ばす。
const { db } = connect();
console.log("worker started");

const PURGE_EVERY_MS = 24 * 60 * 60 * 1000;
const purgeDays = parsePurgeDays(process.env.PURGE_AFTER_DAYS);
if (purgeDays === null)
  console.error("PURGE_AFTER_DAYS が不正（1以上の整数）なので、古い分析の掃除はしません");

let idle = 0;
let lastReap = 0;
let lastPurge = 0;
let lastChannels = 0;
const lister = channelLister();
for (;;) {
  try {
    if (purgeDays !== null && Date.now() - lastPurge > PURGE_EVERY_MS) {
      lastPurge = Date.now();
      const n = await purgeStale(db, { days: purgeDays });
      console.log(`purged messages of ${n} analyses (older than ${purgeDays} days)`);
    }
    if (Date.now() - lastReap > 60_000) {
      await reapStale(db);
      lastReap = Date.now();
    }
    // 登録したチャンネルの見回り（#73）。1分に1回、時刻が来たチャンネルを1つだけ
    // （yt-dlp が詰まっても、ふつうの分析を止めるのは 1 回 60 秒まで）
    if (Date.now() - lastChannels > 60_000) {
      lastChannels = Date.now();
      for (const ch of await dueChannels(db, new Date(), 1)) {
        const r = await checkChannel(db, ch, lister).catch((e) => {
          console.error("channel check error", ch, e);
          return null;
        });
        if (r?.kind === "checked" && r.analyzed.length > 0)
          console.log("channel check", ch, "queued", r.analyzed.length);
      }
    }
    const worked = await processNext(db, fetchChat);
    idle = worked ? 0 : idle + 1;
    if (worked) continue;
  } catch (e) {
    console.error("worker error", e);
    idle += 1;
  }
  await new Promise((r) => setTimeout(r, pickInterval(idle)));
}
