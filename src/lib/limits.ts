function intEnv(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/** 未完了（queued・running）のジョブの上限。超えたら新しい動画の依頼は断る。 */
export const maxPendingJobs = () => intEnv("MAX_PENDING_JOBS", 50);
/** 同時に取得する本数（running）の上限。超えるぶんは queued のまま待つ。 */
export const maxConcurrentFetch = () => intEnv("MAX_CONCURRENT_FETCH", 2);
const rateMax = () => intEnv("RATE_LIMIT_MAX", 10);
const rateWindowMs = () => intEnv("RATE_LIMIT_WINDOW_SEC", 60) * 1000;

export const BUSY_MESSAGE = "混んでいます。少し待ってからもう一度お試しください。";

// 鍵ごとに、数えた時刻と窓の長さ（掃除のときに、その鍵の窓で古いかを決める）
const hits = new Map<string, { windowMs: number; times: number[] }>();

/** 接続元ごとの連打の制限（メモリ内の窓）。通してよければ ok、断るときは待つ秒数を返す。 */
export function checkRate(
  key: string,
  now = Date.now(),
  limit: { max: number; windowMs: number } = { max: rateMax(), windowMs: rateWindowMs() },
): { ok: true } | { ok: false; retryAfterSec: number } {
  const { windowMs } = limit;
  const recent = (hits.get(key)?.times ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit.max) {
    hits.set(key, { windowMs, times: recent });
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)),
    };
  }
  recent.push(now);
  hits.set(key, { windowMs, times: recent });
  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (v.times.every((t) => now - t >= v.windowMs)) hits.delete(k);
  }
  return { ok: true };
}

export function resetRateLimits() {
  hits.clear();
}

/** 連打の制限で数える接続元。逆プロキシの背後にいる前提（#77 で詐称できない取り方に変更）。 */
export function clientKey(headers: Headers): string {
  // 逆プロキシ（nginx の X-Real-IP $remote_addr）が上書きする値を先に使う。
  // X-Forwarded-For の先頭は送り手が自由に書けるので、最後（すぐ手前のプロキシが見た接続元）を使う
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const fwd = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return fwd || "unknown";
}
