import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { connect } from "../db/client";
import { chatBuckets, chatMessages, jobs } from "../db/schema";
import type { Bucket } from "./buckets";
import type { RankInput } from "./channel-rank";
import { laughCond } from "./chat-sql";

/** チャンネルのランキング（#72）に使う配信を DB から読む */

type Db = ReturnType<typeof connect>["db"];

/** 1つのチャンネルで比べる配信の上限（新しい順） */
export const CHANNEL_STREAM_MAX = 200;

/** チャンネルの ID（youtube:UC… / twitch:数字）の形 */
export const CHANNEL_ID = /^(?:youtube:UC[\w-]{10,40}|twitch:\d{1,20})$/;

export type ChannelData = {
  /** チャンネル名（新しい分析に入っているもの）。分からなければ null */
  name: string | null;
  inputs: RankInput[];
};

type Result = {
  title?: unknown;
  videoId?: unknown;
  streamedAt?: unknown;
  lastBucketSec?: unknown;
  channelName?: unknown;
};

/** 分析が終わった同じチャンネルの配信。laugh なら笑いのコメントだけの区間 */
export async function loadChannel(db: Db, channelId: string, laugh: boolean): Promise<ChannelData> {
  if (!CHANNEL_ID.test(channelId)) return { name: null, inputs: [] };
  const rows = await db
    .select({
      id: jobs.id,
      platform: jobs.platform,
      videoId: jobs.videoId,
      result: jobs.result,
      createdAt: jobs.createdAt,
    })
    .from(jobs)
    .where(and(eq(jobs.status, "done"), sql`${jobs.result}->>'channelId' = ${channelId}`))
    .orderBy(
      desc(
        sql`coalesce((${jobs.result}->>'streamedAt')::bigint, extract(epoch from ${jobs.createdAt})::bigint)`,
      ),
    )
    .limit(CHANNEL_STREAM_MAX);
  if (rows.length === 0) return { name: null, inputs: [] };
  const ids = rows.map((r) => r.id);
  const buckets = laugh
    ? await db
        .select({
          jobId: chatMessages.jobId,
          startSec: sql<number>`(floor(${chatMessages.offsetMs} / 30000) * 30)::int`,
          count: sql<number>`count(*)::int`,
        })
        .from(chatMessages)
        .where(
          and(inArray(chatMessages.jobId, ids), sql`${chatMessages.offsetMs} >= 0`, laughCond()),
        )
        .groupBy(chatMessages.jobId, sql`2`)
    : await db
        .select({
          jobId: chatBuckets.jobId,
          startSec: chatBuckets.startSec,
          count: chatBuckets.count,
        })
        .from(chatBuckets)
        .where(inArray(chatBuckets.jobId, ids))
        .orderBy(asc(chatBuckets.startSec));
  const by = new Map<string, Bucket[]>();
  for (const b of buckets) {
    const list = by.get(b.jobId) ?? [];
    list.push({ startSec: b.startSec, count: b.count });
    by.set(b.jobId, list);
  }
  let name: string | null = null;
  const inputs = rows.map((r) => {
    const res = (r.result ?? {}) as Result;
    if (name === null && typeof res.channelName === "string" && res.channelName.trim() !== "")
      name = res.channelName.trim();
    return {
      jobId: r.id,
      title: typeof res.title === "string" ? res.title : "",
      platform: r.platform,
      videoId: typeof res.videoId === "string" ? res.videoId : r.videoId,
      streamedAt:
        typeof res.streamedAt === "number"
          ? res.streamedAt
          : Math.floor(r.createdAt.getTime() / 1000),
      lastBucketSec: typeof res.lastBucketSec === "number" ? res.lastBucketSec : 0,
      buckets: (by.get(r.id) ?? []).sort((a, b) => a.startSec - b.startSec),
    };
  });
  return { name, inputs };
}
