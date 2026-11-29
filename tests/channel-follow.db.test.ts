import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import * as schema from "../src/db/schema";
import { channelChecks, channelFollows, jobs, notices, userJobs, users } from "../src/db/schema";
import type { Listed } from "../src/lib/channel-follow";
import {
  checkChannel,
  dueChannels,
  follow,
  isFollowing,
  listFollows,
  listNotices,
  markNoticesRead,
  unfollow,
  unreadCount,
} from "../src/lib/channel-follow-db";

// 登録したチャンネルの自動分析（#73）：登録の上限・最初の見回り・新着・1日の上限・知らせ
const url = process.env.TEST_DATABASE_URL;
const CH = "youtube:UCabcdefghijklmnopqrstuv";
const yt = (id: string, ended = true): Listed => ({
  videoId: id,
  url: `https://www.youtube.com/watch?v=${id}`,
  ended,
});

describe.skipIf(!url)("登録したチャンネルの自動分析（Postgres、#73）", () => {
  const sql = postgres(url ?? "postgres://invalid", { max: 3 });
  const db = drizzle(sql, { schema });
  let a = "";
  let b = "";

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: "./drizzle" });
  });
  beforeEach(async () => {
    await db.delete(jobs);
    await db.delete(users);
    await db.delete(channelChecks);
    await db.execute("delete from channel_videos");
    const rows = await db
      .insert(users)
      .values([
        { googleSub: "a", email: "a@example.com" },
        { googleSub: "b", email: "b@example.com" },
      ])
      .returning({ id: users.id });
    [a, b] = rows.map((r) => r.id);
    process.env.FOLLOW_MAX = "";
    process.env.AUTO_DAILY_MAX = "";
    process.env.AUTO_PER_CHECK_MAX = "";
  });
  afterAll(async () => {
    await sql.end();
  });

  test("登録・解除。形の合わない ID と上限を超える登録は断る", async () => {
    expect(await follow(db, a, CH)).toEqual({ ok: true });
    expect(await follow(db, a, CH)).toEqual({ ok: true });
    expect(await isFollowing(db, a, CH)).toBe(true);
    expect(await isFollowing(db, b, CH)).toBe(false);
    expect(await follow(db, a, "youtube:x")).toEqual({ ok: false, code: "invalid" });
    process.env.FOLLOW_MAX = "1";
    expect(await follow(db, a, "twitch:123")).toEqual({ ok: false, code: "limit" });
    // すでに登録しているものは上限に関係なく ok
    expect(await follow(db, a, CH)).toEqual({ ok: true });
    await unfollow(db, a, CH);
    expect(await listFollows(db, a)).toEqual([]);
  });

  test("最初の見回りは今ある配信を見たにするだけ。次から新着だけ分析し、登録した人に知らせる", async () => {
    await follow(db, a, CH);
    await follow(db, b, CH);
    const t0 = new Date("2026-11-29T00:00:00Z");
    expect(await dueChannels(db, t0, 5)).toEqual([CH]);
    const first = await checkChannel(
      db,
      CH,
      async () => [yt("old11111111"), yt("live1111111", false)],
      t0,
    );
    expect(first).toEqual({ kind: "baseline", seen: 1 });
    expect(await db.select().from(jobs)).toHaveLength(0);
    // 30分たつまでは見回らない
    expect(await dueChannels(db, new Date("2026-11-29T00:10:00Z"), 5)).toEqual([]);
    const t1 = new Date("2026-11-29T00:31:00Z");
    expect(await dueChannels(db, t1, 5)).toEqual([CH]);
    const r = await checkChannel(
      db,
      CH,
      async () => [yt("new11111111"), yt("live1111111"), yt("old11111111")],
      t1,
    );
    // ライブが終わった配信も新着になる。古い配信は分析しない
    expect(r.kind).toBe("checked");
    const made = await db.select({ videoId: jobs.videoId }).from(jobs);
    expect(made.map((j) => j.videoId).sort()).toEqual(["live1111111", "new11111111"]);
    // 2人とも履歴と知らせに入る
    expect(await db.select().from(userJobs).where(eq(userJobs.userId, b))).toHaveLength(2);
    // もう一度見回っても同じ配信は入れない
    await checkChannel(db, CH, async () => [yt("new11111111")], new Date("2026-11-29T01:10:00Z"));
    expect(await db.select().from(jobs)).toHaveLength(2);
  });

  test("知らせは分析が終わってから数え、マイページを開くと消える", async () => {
    await follow(db, a, CH);
    await checkChannel(db, CH, async () => [], new Date("2026-11-29T00:00:00Z"));
    await checkChannel(db, CH, async () => [yt("new11111111")], new Date("2026-11-29T01:00:00Z"));
    expect(await unreadCount(db, a)).toBe(0);
    expect((await listNotices(db, a, 10))[0]).toMatchObject({ status: "queued", unread: false });
    await db
      .update(jobs)
      .set({ status: "done", result: { title: "新しい配信", totalComments: 5 } });
    expect(await unreadCount(db, a)).toBe(1);
    expect(await unreadCount(db, b)).toBe(0);
    expect((await listNotices(db, a, 10))[0]).toMatchObject({ title: "新しい配信", unread: true });
    await markNoticesRead(db, a);
    expect(await unreadCount(db, a)).toBe(0);
  });

  test("1人あたり1日の上限。超えた人には紐づけない（分析は入れる）", async () => {
    process.env.AUTO_DAILY_MAX = "1";
    await follow(db, a, CH);
    await checkChannel(db, CH, async () => [], new Date("2026-11-29T00:00:00Z"));
    await checkChannel(
      db,
      CH,
      async () => [yt("v1111111111"), yt("v2222222222")],
      new Date("2026-11-29T01:00:00Z"),
    );
    expect(await db.select().from(jobs)).toHaveLength(2);
    expect(await db.select().from(notices)).toHaveLength(1);
    // 日本時間の次の日はまた入る
    await checkChannel(db, CH, async () => [yt("v3333333333")], new Date("2026-11-29T15:30:00Z"));
    expect(await db.select().from(notices)).toHaveLength(2);
  });

  test("読めなかったら失敗を数えて間隔を空ける。登録が0人のチャンネルは見回らない", async () => {
    await follow(db, a, CH);
    const t0 = new Date("2026-11-29T00:00:00Z");
    expect(await checkChannel(db, CH, async () => null, t0)).toEqual({ kind: "failed" });
    // 1回失敗：60分空ける
    expect(await dueChannels(db, new Date("2026-11-29T00:45:00Z"), 5)).toEqual([]);
    expect(await dueChannels(db, new Date("2026-11-29T01:00:00Z"), 5)).toEqual([CH]);
    await db.delete(channelFollows);
    expect(await dueChannels(db, new Date("2026-11-30T00:00:00Z"), 5)).toEqual([]);
  });
});
