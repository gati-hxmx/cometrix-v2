/**
 * 登録したチャンネルの新しいアーカイブを自動で分析する（#73）。DB に触らない決まりだけをここに置く。
 */

/** 見回りで見つけた配信（新しい順） */
export type Listed = {
  videoId: string;
  url: string;
  /** 配信が終わってアーカイブになっているか。ライブ中・予定はまだ分析しない */
  ended: boolean;
};

const intEnv = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/** 1人が登録できるチャンネルの数 */
export const followMax = () => intEnv("FOLLOW_MAX", 10);
/** 1人あたり1日（日本時間）に自動で分析する数 */
export const autoDailyMax = () => intEnv("AUTO_DAILY_MAX", 5);
/** 1回の見回りで1つのチャンネルから分析する数（新しい順） */
export const perCheckMax = () => intEnv("AUTO_PER_CHECK_MAX", 3);
/** 見回りの間隔（分）。続けて失敗したら倍ずつ空ける（16倍まで） */
export const checkIntervalMin = () => intEnv("CHANNEL_CHECK_MIN", 30);
/** 見回りで読む配信の数（新しい順） */
export const LIST_SIZE = 10;

/**
 * 新着の見つけ方。listed は新しい順。
 * - 終わっていない配信（ライブ中・予定）は触らない（次の見回りでまた見る）
 * - 見たことのない終わった配信のうち、新しい max 本を分析する
 * - それより古い見たことのない配信は「見た」にするだけ（たまった分を一度に分析しない）
 */
export function pickNew(
  listed: Listed[],
  seen: ReadonlySet<string>,
  max: number,
): { analyze: Listed[]; skip: Listed[] } {
  const fresh = listed.filter((v) => v.ended && !seen.has(v.videoId));
  const unique = fresh.filter((v, i) => fresh.findIndex((w) => w.videoId === v.videoId) === i);
  return { analyze: unique.slice(0, max), skip: unique.slice(max) };
}

/** 次に見回る時刻。まだ一度も見ていなければ今すぐ */
export function nextCheckAt(checkedAt: Date | null, failures: number, intervalMin: number): Date {
  if (!checkedAt) return new Date(0);
  const factor = 2 ** Math.min(Math.max(failures, 0), 4);
  return new Date(checkedAt.getTime() + intervalMin * 60_000 * factor);
}

/** 日本時間のその日の 0 時 */
export function jstDayStart(now: Date): Date {
  const JST = 9 * 3600_000;
  const day = Math.floor((now.getTime() + JST) / 86_400_000);
  return new Date(day * 86_400_000 - JST);
}
