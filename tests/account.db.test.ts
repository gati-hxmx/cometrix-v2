import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import * as schema from "../src/db/schema";
import {
  channelFollows,
  jobs,
  notices,
  sessions,
  userData,
  userJobs,
  users,
} from "../src/db/schema";
import { deleteAccount } from "../src/lib/account";

// 退会（#10）：本人のものだけが消え、ほかの人のものと分析の結果は残る
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("退会（Postgres、#10）", () => {
  const sql = postgres(url ?? "postgres://invalid", { max: 3 });
  const db = drizzle(sql, { schema });

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: "./drizzle" });
  });
  beforeEach(async () => {
    await db.delete(jobs);
    await db.delete(users);
  });
  afterAll(async () => {
    await sql.end();
  });

  test("本人の鍵・履歴・メモ・登録・知らせだけが消える", async () => {
    const [a, b] = (
      await db
        .insert(users)
        .values([
          { googleSub: "a", email: "a@example.com" },
          { googleSub: "b", email: "b@example.com" },
        ])
        .returning({ id: users.id })
    ).map((r) => r.id);
    const [job] = await db
      .insert(jobs)
      .values({ url: "https://www.youtube.com/watch?v=aaaaaaaaaaa", videoId: "aaaaaaaaaaa" })
      .returning({ id: jobs.id });
    const ch = "youtube:UCabcdefghijklmnopqrstuv";
    for (const u of [a, b]) {
      await db
        .insert(sessions)
        .values({ id: `s-${u}`, userId: u, expiresAt: new Date(Date.now() + 1e9) });
      await db.insert(userJobs).values({ userId: u, jobId: job.id });
      await db
        .insert(userData)
        .values({ userId: u, key: `cometrix:memo:${job.id}`, value: "メモ" });
      await db.insert(channelFollows).values({ userId: u, channelId: ch });
      await db.insert(notices).values({ userId: u, jobId: job.id });
    }

    expect(await deleteAccount(db, a)).toBe(true);

    for (const [table, col] of [
      [sessions, sessions.userId],
      [userJobs, userJobs.userId],
      [userData, userData.userId],
      [channelFollows, channelFollows.userId],
      [notices, notices.userId],
    ] as const) {
      expect(await db.select().from(table).where(eq(col, a))).toHaveLength(0);
      expect(await db.select().from(table).where(eq(col, b))).toHaveLength(1);
    }
    expect(await db.select().from(users)).toHaveLength(1);
    // 分析の結果は残る
    expect(await db.select().from(jobs)).toHaveLength(1);
    // もう一度は消えない
    expect(await deleteAccount(db, a)).toBe(false);
  });

  test("users を参照する外部キーはすべて ON DELETE CASCADE（表を足したときの付け忘れを止める）", async () => {
    const rows = await sql<{ table: string; action: string }[]>`
      select c.conrelid::regclass::text as table, c.confdeltype as action
      from pg_constraint c
      where c.contype = 'f' and c.confrelid = 'users'::regclass`;
    expect(rows.length).toBeGreaterThanOrEqual(5);
    expect(rows.filter((r) => r.action !== "c")).toEqual([]);
  });
});
