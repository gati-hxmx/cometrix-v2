import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import * as schema from "../src/db/schema";
import { jobs, userJobs, users } from "../src/db/schema";
import { countHistory, listHistory } from "../src/lib/history";

// 分析の履歴（#8）：自分が始めた分析だけを新しい順に。ほかの人の履歴は見えない。
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("分析の履歴（Postgres、#8）", () => {
  const sql = postgres(url ?? "postgres://invalid", { max: 3 });
  const db = drizzle(sql, { schema });

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: "./drizzle" });
  });
  beforeEach(async () => {
    await db.delete(users);
    await db.delete(jobs);
  });
  afterAll(async () => {
    await sql.end();
  });

  async function user(sub: string) {
    const [u] = await db
      .insert(users)
      .values({ googleSub: sub, email: `${sub}@example.com` })
      .returning({ id: users.id });
    return u.id;
  }
  async function job(videoId: string, status: "done" | "running" | "failed", title = "") {
    const [j] = await db
      .insert(jobs)
      .values({
        url: `https://www.youtube.com/watch?v=${videoId}`,
        videoId,
        status,
        result: status === "done" ? { title, videoId, totalComments: 1234 } : { progress: 0.5 },
      })
      .returning({ id: jobs.id });
    return j.id;
  }
  const at = (min: number) => new Date(Date.UTC(2026, 10, 29, 0, min));

  test("自分の分析だけを新しい順に。ほかの人の分析は入らない", async () => {
    const a = await user("a");
    const b = await user("b");
    const j1 = await job("aaaaaaaaaa1", "done", "一つめ");
    const j2 = await job("aaaaaaaaaa2", "running");
    const jf = await job("aaaaaaaaaa3", "failed");
    const jb = await job("bbbbbbbbbb1", "done", "B さんだけ");
    const shared = await job("cccccccccc1", "done", "二人とも");
    await db.insert(userJobs).values([
      { userId: a, jobId: jf, createdAt: at(0) },
      { userId: a, jobId: j1, createdAt: at(1) },
      { userId: a, jobId: j2, createdAt: at(3) },
      { userId: a, jobId: shared, createdAt: at(2) },
      { userId: b, jobId: jb, createdAt: at(4) },
      { userId: b, jobId: shared, createdAt: at(5) },
    ]);

    const mine = await listHistory(db, a, 10);
    expect(mine.map((h) => h.id)).toEqual([j2, shared, j1, jf]);
    expect(mine.some((h) => h.id === jb)).toBe(false);
    expect(await countHistory(db, a)).toBe(4);
    expect(mine[3]).toMatchObject({
      status: "failed",
      title: "",
      totalComments: null,
      videoId: "aaaaaaaaaa3",
    });
    expect(mine[1]).toMatchObject({
      title: "二人とも",
      totalComments: 1234,
      videoId: "cccccccccc1",
      status: "done",
      platform: "youtube",
    });
    expect(mine[1].analyzedAt.toISOString()).toBe(at(2).toISOString());
    // 分析中は題名・コメント数を出さない（途中の進み具合を結果と取り違えない）
    expect(mine[0]).toMatchObject({ status: "running", title: "", totalComments: null });

    const theirs = await listHistory(db, b, 10);
    expect(theirs.map((h) => h.id)).toEqual([shared, jb]);
    expect(await countHistory(db, b)).toBe(2);
  });

  test("件数の上限で切る。ログインしたことのない人は空", async () => {
    const a = await user("a");
    for (let i = 0; i < 7; i++) {
      const j = await job(`dddddddddd${i}`, "done", `#${i}`);
      await db.insert(userJobs).values({ userId: a, jobId: j, createdAt: at(i) });
    }
    const top = await listHistory(db, a, 5);
    expect(top.map((h) => h.title)).toEqual(["#6", "#5", "#4", "#3", "#2"]);
    expect(await countHistory(db, a)).toBe(7);
    const nobody = await user("nobody");
    expect(await listHistory(db, nobody, 5)).toEqual([]);
    expect(await countHistory(db, nobody)).toBe(0);
  });

  test("分析を消すと履歴からも消える", async () => {
    const a = await user("a");
    const j = await job("eeeeeeeeee1", "done", "消す");
    await db.insert(userJobs).values({ userId: a, jobId: j });
    await db.delete(jobs);
    expect(await listHistory(db, a, 5)).toEqual([]);
  });
});
