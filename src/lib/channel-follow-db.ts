import { and, count, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { linkJob } from "../auth/session";
import type { connect } from "../db/client";
import { channelChecks, channelFollows, channelVideos, jobs, notices } from "../db/schema";
import {
  autoDailyMax,
  checkIntervalMin,
  followMax,
  jstDayStart,
  type Listed,
  perCheckMax,
  pickNew,
} from "./channel-follow";
import { CHANNEL_ID } from "./channel-rank-db";
import type { HistoryItem } from "./history";
import { enqueue } from "./jobs";
import { maxPendingJobs } from "./limits";

/** 登録したチャンネルと自動分析の知らせ（#73）を DB で扱う */

type Db = ReturnType<typeof connect>["db"];

export type FollowResult = { ok: true } | { ok: false; code: "invalid" | "limit" | "unknown" };

/** チャンネルを登録する。上限（followMax）を超えるときは limit */
export async function follow(db: Db, userId: string, channelId: string): Promise<FollowResult> {
  if (!CHANNEL_ID.test(channelId)) return { ok: false, code: "invalid" };
  return db.transaction(async (tx) => {
    // 同じ人の登録を順に処理し、上限を同時に超えないようにする
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`follow:${userId}`}))`);
    const [already] = await tx
      .select({ n: count() })
      .from(channelFollows)
      .where(and(eq(channelFollows.userId, userId), eq(channelFollows.channelId, channelId)));
    if (already.n > 0) return { ok: true } as const;
    const [mine] = await tx
      .select({ n: count() })
      .from(channelFollows)
      .where(eq(channelFollows.userId, userId));
    if (mine.n >= followMax()) return { ok: false, code: "limit" } as const;
    // 分析したことのあるチャンネルだけ（存在しない ID で見回りを増やさない）
    const known = await tx
      .select({ id: jobs.id })
      .from(jobs)
      .where(and(eq(jobs.status, "done"), sql`${jobs.result}->>'channelId' = ${channelId}`))
      .limit(1);
    if (known.length === 0) return { ok: false, code: "unknown" } as const;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`channel:${channelId}`}))`);
    const [others] = await tx
      .select({ n: count() })
      .from(channelFollows)
      .where(eq(channelFollows.channelId, channelId));
    await tx.insert(channelFollows).values({ userId, channelId }).onConflictDoNothing();
    // 0 人から 1 人になったら、今ある配信を「見た」にするところからやり直す
    // （誰も登録していなかったあいだの配信を分析しない）
    if (others.n === 0)
      await tx
        .insert(channelChecks)
        .values({ channelId })
        .onConflictDoUpdate({
          target: channelChecks.channelId,
          set: { checkedAt: null, baselinedAt: null, failures: 0 },
        });
    return { ok: true } as const;
  });
}

export async function unfollow(db: Db, userId: string, channelId: string): Promise<void> {
  await db
    .delete(channelFollows)
    .where(and(eq(channelFollows.userId, userId), eq(channelFollows.channelId, channelId)));
}

export async function isFollowing(db: Db, userId: string, channelId: string): Promise<boolean> {
  const [r] = await db
    .select({ n: count() })
    .from(channelFollows)
    .where(and(eq(channelFollows.userId, userId), eq(channelFollows.channelId, channelId)));
  return r.n > 0;
}

export type FollowItem = { channelId: string; name: string | null; createdAt: Date };

/** 登録したチャンネル（新しく登録した順）。名前はそのチャンネルの新しい分析から */
export async function listFollows(db: Db, userId: string): Promise<FollowItem[]> {
  const rows = await db
    .select({
      channelId: channelFollows.channelId,
      createdAt: channelFollows.createdAt,
      name: sql<string | null>`(
        select ${jobs.result}->>'channelName' from ${jobs}
        where ${jobs.result}->>'channelId' = ${channelFollows.channelId}
          and ${jobs.result}->>'channelName' is not null
        order by ${jobs.createdAt} desc limit 1)`,
    })
    .from(channelFollows)
    .where(eq(channelFollows.userId, userId))
    .orderBy(desc(channelFollows.createdAt));
  return rows;
}

/** 見回りの時刻が来たチャンネル（登録している人がいるものだけ） */
export async function dueChannels(db: Db, now: Date, limit: number): Promise<string[]> {
  const interval = checkIntervalMin();
  const rows = await db
    .select({ channelId: channelChecks.channelId })
    .from(channelChecks)
    .where(
      and(
        sql`exists (select 1 from ${channelFollows} where ${channelFollows.channelId} = ${channelChecks.channelId})`,
        sql`(${channelChecks.checkedAt} is null or ${channelChecks.checkedAt}
          + make_interval(mins => ${interval} * power(2, least(${channelChecks.failures}, 4))::int)
          <= ${now.toISOString()}::timestamptz)`,
      ),
    )
    .orderBy(sql`${channelChecks.checkedAt} asc nulls first`)
    .limit(limit);
  return rows.map((r) => r.channelId);
}

/** 見回りで配信の一覧を読む。読めなかったら null */
export type Lister = (channelId: string) => Promise<Listed[] | null>;

export type CheckResult =
  | { kind: "failed" }
  | { kind: "baseline"; seen: number }
  | { kind: "checked"; analyzed: string[]; busy: boolean };

/**
 * 1つのチャンネルを見回る。
 * - 最初の1回は、今ある配信を「見た」にするだけ（登録より前の配信は分析しない）
 * - 2回目からは新着（pickNew）を分析に入れ、登録している人それぞれに紐づけて知らせを作る。
 *   1人あたり1日の上限（autoDailyMax）を超える人には紐づけない（分析そのものは入れる）
 * - 混んでいて分析に入れられなかった配信は「見た」にしない（次の見回りでまた試す）
 */
export async function checkChannel(
  db: Db,
  channelId: string,
  list: Lister,
  now = new Date(),
): Promise<CheckResult> {
  const [state] = await db
    .select()
    .from(channelChecks)
    .where(eq(channelChecks.channelId, channelId));
  const listed = await list(channelId).catch(() => null);
  if (!listed) {
    await db
      .update(channelChecks)
      .set({ checkedAt: now, failures: sql`${channelChecks.failures} + 1` })
      .where(eq(channelChecks.channelId, channelId));
    return { kind: "failed" };
  }
  const markSeen = async (ids: string[]) => {
    if (ids.length === 0) return;
    await db
      .insert(channelVideos)
      .values(ids.map((videoId) => ({ channelId, videoId, seenAt: now })))
      .onConflictDoNothing();
  };
  const done = () =>
    db
      .update(channelChecks)
      .set({ checkedAt: now, failures: 0 })
      .where(eq(channelChecks.channelId, channelId));

  // まだ今ある配信を「見た」にしていなければ、それだけをする（読めなかった見回りは数えない）
  if (!state?.baselinedAt) {
    const ended = listed.filter((v) => v.ended).map((v) => v.videoId);
    await markSeen(ended);
    await db
      .insert(channelChecks)
      .values({ channelId, checkedAt: now, baselinedAt: now, failures: 0 })
      .onConflictDoUpdate({
        target: channelChecks.channelId,
        set: { checkedAt: now, baselinedAt: now, failures: 0 },
      });
    return { kind: "baseline", seen: ended.length };
  }

  const ids = listed.map((v) => v.videoId);
  const seenRows = ids.length
    ? await db
        .select({ videoId: channelVideos.videoId })
        .from(channelVideos)
        .where(and(eq(channelVideos.channelId, channelId), inArray(channelVideos.videoId, ids)))
    : [];
  const { analyze, skip } = pickNew(listed, new Set(seenRows.map((r) => r.videoId)), perCheckMax());
  const followers = (
    await db
      .select({ userId: channelFollows.userId })
      .from(channelFollows)
      .where(eq(channelFollows.channelId, channelId))
  ).map((r) => r.userId);

  const analyzed: string[] = [];
  let busy = false;
  for (const v of analyze) {
    // 手で入れる分析のために、待ちの上限の半分を残す
    const [pending] = await db
      .select({ n: count() })
      .from(jobs)
      .where(inArray(jobs.status, ["queued", "running"]));
    if (pending.n >= Math.floor(maxPendingJobs() / 2)) {
      busy = true;
      break;
    }
    const res = await enqueue(db, v.url);
    if (!res.ok) {
      if (res.code === "busy") {
        busy = true;
        break;
      }
      // URL の形が合わないなど、何度試しても入らないものは「見た」にして終わる
      await markSeen([v.videoId]);
      continue;
    }
    for (const userId of followers) await notify(db, userId, res.id, now);
    await markSeen([v.videoId]);
    analyzed.push(res.id);
  }
  if (!busy) await markSeen(skip.map((v) => v.videoId));
  await done();
  return { kind: "checked", analyzed, busy };
}

/** 1人に自動分析を紐づけて知らせを作る。その日の上限を超えたら何もしない */
async function notify(db: Db, userId: string, jobId: string, now: Date): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`notice:${userId}`}))`);
    const [today] = await tx
      .select({ n: count() })
      .from(notices)
      .where(and(eq(notices.userId, userId), gte(notices.createdAt, jstDayStart(now))));
    if (today.n >= autoDailyMax()) return false;
    const inserted = await tx
      .insert(notices)
      .values({ userId, jobId, createdAt: now })
      .onConflictDoNothing()
      .returning({ jobId: notices.jobId });
    if (inserted.length === 0) return false;
    await linkJob(tx as unknown as Db, userId, jobId);
    return true;
  });
}

/** まだ見ていない知らせの数（分析が終わったものだけ） */
export async function unreadCount(db: Db, userId: string): Promise<number> {
  const [r] = await db
    .select({ n: count() })
    .from(notices)
    .innerJoin(jobs, eq(jobs.id, notices.jobId))
    .where(and(eq(notices.userId, userId), isNull(notices.readAt), eq(jobs.status, "done")));
  return r.n;
}

export type NoticeItem = HistoryItem & { unread: boolean };

/** 自動で分析した配信（新しい順）。分析中のものも出す */
export async function listNotices(db: Db, userId: string, limit: number): Promise<NoticeItem[]> {
  const rows = await db
    .select({
      id: jobs.id,
      platform: jobs.platform,
      videoId: jobs.videoId,
      status: jobs.status,
      result: jobs.result,
      createdAt: notices.createdAt,
      readAt: notices.readAt,
    })
    .from(notices)
    .innerJoin(jobs, eq(jobs.id, notices.jobId))
    .where(eq(notices.userId, userId))
    .orderBy(desc(notices.createdAt), desc(jobs.id))
    .limit(limit);
  return rows.map((r) => {
    const res = (r.result ?? {}) as { title?: unknown; totalComments?: unknown };
    const done = r.status === "done";
    return {
      id: r.id,
      platform: r.platform,
      videoId: r.videoId,
      status: r.status,
      title: done && typeof res.title === "string" ? res.title : "",
      totalComments: done && typeof res.totalComments === "number" ? res.totalComments : null,
      analyzedAt: r.createdAt,
      unread: done && r.readAt === null,
    };
  });
}

/** 見せた知らせだけを「見た」にする（マイページで「新着」の札を出したもの） */
export async function markNoticesRead(
  db: Db,
  userId: string,
  jobIds: string[],
  now = new Date(),
): Promise<void> {
  if (jobIds.length === 0) return;
  await db
    .update(notices)
    .set({ readAt: now })
    .where(and(eq(notices.userId, userId), isNull(notices.readAt), inArray(notices.jobId, jobIds)));
}
