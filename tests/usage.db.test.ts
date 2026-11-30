import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import * as schema from "../src/db/schema";
import { usageCounts } from "../src/db/schema";
import { resetRateLimits } from "../src/lib/limits";
import { tokyoDay } from "../src/lib/usage";
import { countUsage, usageTotals } from "../src/lib/usage-db";

// 個人を追わないアクセス解析（#81）：日ごと・操作ごとの数だけを数える
const url = process.env.TEST_DATABASE_URL;
const ORIGIN = "http://localhost:3000";

test("日付は日本時間で区切る", () => {
  expect(tokyoDay(new Date("2026-11-30T14:59:59Z"))).toBe("2026-11-30");
  expect(tokyoDay(new Date("2026-11-30T15:00:00Z"))).toBe("2026-12-01");
});

describe.skipIf(!url)("操作の回数（Postgres、#81）", () => {
  const sql = postgres(url ?? "postgres://invalid", { max: 3 });
  const db = drizzle(sql, { schema });
  let route: typeof import("../src/app/api/usage/route");

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.APP_ORIGIN = ORIGIN;
    await migrate(db, { migrationsFolder: "./drizzle" });
    route = await import("../src/app/api/usage/route");
  });
  beforeEach(async () => {
    await db.delete(usageCounts);
    resetRateLimits();
  });
  afterAll(async () => {
    await sql.end();
  });

  const post = (body: unknown, origin = ORIGIN, ip = "1.2.3.4") =>
    route.POST(
      new Request(`${ORIGIN}/api/usage`, {
        method: "POST",
        headers: { origin, "x-real-ip": ip, "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );

  test("同じ日・同じ操作は1行で数を足し、日が変われば別の行", async () => {
    const d1 = new Date("2026-11-30T03:00:00Z");
    await countUsage(db, "analyze_start", d1);
    await countUsage(db, "analyze_start", d1);
    await countUsage(db, "export_png", d1);
    await countUsage(db, "analyze_start", new Date("2026-12-01T03:00:00Z"));
    const rows = await db.select().from(usageCounts).orderBy(usageCounts.day, usageCounts.name);
    expect(rows).toEqual([
      { day: "2026-11-30", name: "analyze_start", count: 2 },
      { day: "2026-11-30", name: "export_png", count: 1 },
      { day: "2026-12-01", name: "analyze_start", count: 1 },
    ]);
  });

  test("同時に数えても取りこぼさない", async () => {
    const now = new Date("2026-11-30T03:00:00Z");
    await Promise.all(Array.from({ length: 20 }, () => countUsage(db, "clip_add", now)));
    const [row] = await db.select().from(usageCounts);
    expect(row.count).toBe(20);
  });

  test("直近の日数の合計を多い順に出す", async () => {
    const now = new Date("2026-11-30T03:00:00Z");
    await countUsage(db, "export_png", new Date("2026-10-01T03:00:00Z")); // 30 日より前
    await countUsage(db, "export_png", now);
    await countUsage(db, "analyze_start", now);
    await countUsage(db, "analyze_start", new Date("2026-11-01T03:00:00Z"));
    expect(await usageTotals(db, 30, now)).toEqual([
      { name: "analyze_start", count: 2 },
      { name: "export_png", count: 1 },
    ]);
  });

  test("API：決まった操作だけを数え、だれが送ったかは残さない", async () => {
    expect((await post({ name: "share_create" })).status).toBe(204);
    expect((await post({ name: "nope" })).status).toBe(400);
    expect((await post({ name: "share_create" }, "https://evil.example")).status).toBe(403);
    const rows = await db.select().from(usageCounts);
    expect(rows).toEqual([{ day: tokyoDay(), name: "share_create", count: 1 }]);
    // 表は日付・操作・回数だけ（IP・利用者の欄がない）
    expect(Object.keys(rows[0]).sort()).toEqual(["count", "day", "name"]);
  });

  test("API：同じ接続元から1分に31回目は数えない", async () => {
    for (let i = 0; i < 30; i++) expect((await post({ name: "clip_add" })).status).toBe(204);
    expect((await post({ name: "clip_add" })).status).toBe(429);
    const [row] = await db.select().from(usageCounts);
    expect(row.count).toBe(30);
  });
});
