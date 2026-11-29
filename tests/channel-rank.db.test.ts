import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import * as schema from "../src/db/schema";
import { chatBuckets, chatMessages, jobs } from "../src/db/schema";
import { loadChannel } from "../src/lib/channel-rank-db";

// チャンネルのランキング（#72）：同じチャンネルの終わった分析だけを読む。笑いは笑いのコメントだけで数える。
const url = process.env.TEST_DATABASE_URL;
const CH = "youtube:UCabcdefghijklmnopqrstuv";

describe.skipIf(!url)("チャンネルの配信を読む（Postgres、#72）", () => {
  const sql = postgres(url ?? "postgres://invalid", { max: 3 });
  const db = drizzle(sql, { schema });

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: "./drizzle" });
  });
  beforeEach(async () => {
    await db.delete(jobs);
  });
  afterAll(async () => {
    await sql.end();
  });

  async function job(v: string, channelId: string | null, status: "done" | "failed", extra = {}) {
    const [j] = await db
      .insert(jobs)
      .values({
        url: `https://www.youtube.com/watch?v=${v}`,
        videoId: v,
        status,
        result:
          status === "done"
            ? {
                title: `題 ${v}`,
                videoId: v,
                lastBucketSec: 60,
                ...(channelId ? { channelId } : {}),
                ...extra,
              }
            : null,
      })
      .returning({ id: jobs.id });
    return j.id;
  }

  test("同じチャンネルの終わった分析だけ。新しい配信の名前を見出しに", async () => {
    const a = await job("aaaaaaaaaa1", CH, "done", {
      streamedAt: 1_700_000_000,
      channelName: "古い名前",
    });
    const b = await job("aaaaaaaaaa2", CH, "done", {
      streamedAt: 1_800_000_000,
      channelName: "あおい",
    });
    await job("aaaaaaaaaa3", "youtube:UCzzzzzzzzzzzzzzzzzzzzzz", "done");
    await job("aaaaaaaaaa4", null, "done");
    await job("aaaaaaaaaa5", CH, "failed");
    await db.insert(chatBuckets).values([
      { jobId: a, startSec: 0, count: 5 },
      { jobId: a, startSec: 30, count: 9 },
      { jobId: b, startSec: 60, count: 4 },
    ]);
    const r = await loadChannel(db, CH, false);
    expect(r.name).toBe("あおい");
    expect(r.inputs.map((i) => i.jobId)).toEqual([b, a]);
    expect(r.inputs[1]).toMatchObject({
      title: "題 aaaaaaaaaa1",
      videoId: "aaaaaaaaaa1",
      streamedAt: 1_700_000_000,
      lastBucketSec: 60,
      buckets: [
        { startSec: 0, count: 5 },
        { startSec: 30, count: 9 },
      ],
    });
  });

  test("笑いにすると笑いのコメントだけを30秒ごとに数える（配信の前は数えない）", async () => {
    const a = await job("bbbbbbbbbb1", CH, "done");
    await db.insert(chatMessages).values([
      { jobId: a, offsetMs: 1_000, author: "x", body: "草" },
      { jobId: a, offsetMs: 2_000, author: "y", body: "wwww" },
      { jobId: a, offsetMs: 3_000, author: "y", body: "こんにちは" },
      { jobId: a, offsetMs: 31_000, author: "z", body: "笑" },
      { jobId: a, offsetMs: -5_000, author: "z", body: "草" },
    ]);
    const r = await loadChannel(db, CH, true);
    expect(r.inputs[0].buckets).toEqual([
      { startSec: 0, count: 2 },
      { startSec: 30, count: 1 },
    ]);
  });

  test("形の違う ID は読まない", async () => {
    await job("cccccccccc1", CH, "done");
    expect(await loadChannel(db, "youtube:x' or 1=1", false)).toEqual({ name: null, inputs: [] });
    expect(await loadChannel(db, "youtube:UCnone0000000000000000", false)).toEqual({
      name: null,
      inputs: [],
    });
  });
});
