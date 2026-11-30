import { BUCKET_SECONDS, type Bucket } from "./buckets";
import { fillBuckets } from "./chat-filter";
import { pickPeaks } from "./toc";

/**
 * チャンネルのランキング（#72）。同じチャンネルで分析した配信を、盛り上がった順に並べる。
 * - 配信ごと：1分あたりのコメント数（長い配信が有利にならないよう、配信の長さでならす）
 * - 場面ごと：目次（B1）の山を全部の配信から集め、その配信の「いつも」（30秒あたりの平均）の何倍かで並べる。
 *   人気が伸びたチャンネルでも、昔の配信の山が埋もれない。いつもが 30 秒に 1 件より少ないときは 1 件とみなす
 *   （笑いだけのように数が少ないとき、3 件の山が何十倍にならないように）
 * 笑いにするときは、同じ計算を笑いのコメントの区間で行う（呼ぶ側が笑いの区間を渡す）。
 */

export type RankInput = {
  jobId: string;
  title: string;
  platform: "youtube" | "twitch";
  videoId: string | null;
  /** 配信の時刻（秒）。無ければ分析した時刻 */
  streamedAt: number;
  /** 最後の区間の始まり（秒）。配信の長さ＝これ＋30秒 */
  lastBucketSec: number;
  /** 30秒ごとの数（0 の区間は無くてよい） */
  buckets: Bucket[];
};

export type StreamRank = {
  jobId: string;
  title: string;
  platform: "youtube" | "twitch";
  videoId: string | null;
  streamedAt: number;
  durationSec: number;
  total: number;
  /** 1分あたり（小数1桁） */
  perMin: number;
  /** いちばん多かった30秒の数 */
  peak: number;
};

export type SceneRank = {
  jobId: string;
  title: string;
  platform: "youtube" | "twitch";
  videoId: string | null;
  streamedAt: number;
  startSec: number;
  count: number;
  /** その配信のいつもの何倍か（小数1桁） */
  ratio: number;
};

/** 場面ごとに出す上限 */
export const SCENE_MAX = 50;
/** いつもの下限（30秒あたり） */
export const BASE_MIN = 1;

const round1 = (n: number) => Math.round(n * 10) / 10;

function durationOf(s: RankInput): number {
  const last = Math.max(s.lastBucketSec, ...s.buckets.map((b) => b.startSec), 0);
  return last + BUCKET_SECONDS;
}

/** 配信ごとの順位。1分あたりの多い順、同じなら新しい順。コメントが 0 の配信は入れない */
export function rankStreams(list: RankInput[]): StreamRank[] {
  return list
    .map((s) => {
      const durationSec = durationOf(s);
      const total = s.buckets.reduce((n, b) => n + b.count, 0);
      return {
        jobId: s.jobId,
        title: s.title,
        platform: s.platform,
        videoId: s.videoId,
        streamedAt: s.streamedAt,
        durationSec,
        total,
        perMin: round1(total / (durationSec / 60)),
        peak: s.buckets.reduce((m, b) => Math.max(m, b.count), 0),
      };
    })
    .filter((s) => s.total > 0)
    .sort((a, b) => b.perMin - a.perMin || b.streamedAt - a.streamedAt);
}

/** 1つの配信の山を、いつもの何倍かの大きい順に */
function scenesOf(s: RankInput): SceneRank[] {
  const durationSec = durationOf(s);
  const filled = fillBuckets(s.buckets, durationSec - BUCKET_SECONDS);
  const total = filled.reduce((n, b) => n + b.count, 0);
  if (total === 0) return [];
  const base = Math.max(total / filled.length, BASE_MIN);
  return pickPeaks(filled)
    .map((p) => ({
      jobId: s.jobId,
      title: s.title,
      platform: s.platform,
      videoId: s.videoId,
      streamedAt: s.streamedAt,
      startSec: p.startSec,
      count: p.count,
      ratio: round1(p.count / base),
    }))
    .sort((a, b) => b.ratio - a.ratio || b.count - a.count || a.startSec - b.startSec);
}

/** 場面ごとの順位。いつもの何倍かの大きい順、同じなら数の多い順、新しい順 */
export function rankScenes(list: RankInput[], max = SCENE_MAX): SceneRank[] {
  const out = list.flatMap(scenesOf);
  out.sort((a, b) => b.ratio - a.ratio || b.count - a.count || b.streamedAt - a.streamedAt);
  return out.slice(0, max);
}

/** 画面の URL（/channel/youtube/UC… ・ /channel/twitch/数字）。チャンネルの ID の形でなければ null */
export function channelPath(channelId: unknown): string | null {
  if (typeof channelId !== "string") return null;
  const m = /^(youtube:UC[\w-]{10,40}|twitch:\d{1,20})$/.exec(channelId);
  if (!m) return null;
  const [platform, id] = channelId.split(":");
  return `/channel/${platform}/${id}`;
}

/** 分析画面の「この時刻から」（?t=秒）。0〜48時間の整数だけ受け付ける */
export function parseStartSec(v: unknown): number | null {
  if (typeof v !== "string" || !/^\d{1,6}$/.test(v)) return null;
  const n = Number(v);
  return n <= 48 * 3600 ? n : null;
}
