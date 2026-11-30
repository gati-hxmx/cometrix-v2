import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import * as schema from "../src/db/schema";
import { jobs, userData, users } from "../src/db/schema";

// メモなどをアカウントに保存する（#71）：/api/me/data の読み書きと引き継ぎ。ほかの人の分は読めない。
const url = process.env.TEST_DATABASE_URL;
const J = "0f4cd963-1111-4222-8333-444455556666";
const MEMO = `cometrix:memo:${J}`;
const ORIGIN = "http://localhost:3000";

describe.skipIf(!url)("アカウントに保存（Postgres、#71）", () => {
  const sql = postgres(url ?? "postgres://invalid", { max: 3 });
  const db = drizzle(sql, { schema });
  let s: typeof import("../src/auth/session");
  let route: typeof import("../src/app/api/me/data/route");

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.APP_ORIGIN = ORIGIN;
    await migrate(db, { migrationsFolder: "./drizzle" });
    s = await import("../src/auth/session");
    route = await import("../src/app/api/me/data/route");
  });
  beforeEach(async () => {
    await db.delete(users);
    await db.delete(jobs);
  });
  afterAll(async () => {
    delete process.env.APP_ORIGIN;
    await sql.end();
  });

  async function login(sub: string) {
    const id = await s.upsertUser(db, {
      sub,
      email: `${sub}@example.com`,
      name: sub,
      picture: null,
    });
    return { id, token: (await s.createSession(db, id)).token };
  }
  const get = (key: string, token?: string) =>
    route.GET(
      new Request(`${ORIGIN}/api/me/data?key=${encodeURIComponent(key)}`, {
        headers: token ? { cookie: `cx_session=${token}` } : {},
      }),
    );
  const put = (body: unknown, token?: string, origin: string | null = ORIGIN) =>
    route.PUT(
      new Request(`${ORIGIN}/api/me/data`, {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          ...(origin ? { origin } : {}),
          ...(token ? { cookie: `cx_session=${token}` } : {}),
        },
        body: JSON.stringify(body),
      }),
    );

  test("書いたものを読める。null で消える", async () => {
    const a = await login("a");
    expect(await (await get(MEMO, a.token)).json()).toEqual({ value: null });
    expect((await put({ key: MEMO, value: "メモ [1:00]" }, a.token)).status).toBe(200);
    expect(await (await get(MEMO, a.token)).json()).toEqual({ value: "メモ [1:00]" });
    await put({ key: MEMO, value: "書き直し" }, a.token);
    expect(await (await get(MEMO, a.token)).json()).toEqual({ value: "書き直し" });
    await put({ key: MEMO, value: null }, a.token);
    expect(await (await get(MEMO, a.token)).json()).toEqual({ value: null });
    expect(await db.select().from(userData)).toHaveLength(0);
  });

  test("ほかの人の分は読めず、上書きもされない", async () => {
    const a = await login("a");
    const b = await login("b");
    await put({ key: MEMO, value: "A のメモ" }, a.token);
    expect(await (await get(MEMO, b.token)).json()).toEqual({ value: null });
    await put({ key: MEMO, value: "B のメモ" }, b.token);
    expect(await (await get(MEMO, a.token)).json()).toEqual({ value: "A のメモ" });
    expect(await (await get(MEMO, b.token)).json()).toEqual({ value: "B のメモ" });
  });

  test("引き継ぎ：アカウントの分と合わせて返す", async () => {
    const a = await login("a");
    await put({ key: MEMO, value: "別の端末" }, a.token);
    const res = await put({ key: MEMO, value: "このブラウザ", merge: true }, a.token);
    expect(await res.json()).toEqual({ value: "別の端末\n\nこのブラウザ" });
    expect(await (await get(MEMO, a.token)).json()).toEqual({ value: "別の端末\n\nこのブラウザ" });
    // 同じものをもう一度引き継いでも重ならない
    await put({ key: MEMO, value: "このブラウザ", merge: true }, a.token);
    expect(await (await get(MEMO, a.token)).json()).toEqual({ value: "別の端末\n\nこのブラウザ" });
  });

  test("引き継ぎ：範囲と絞り込みも合わせる。大文字の ID も同じ行", async () => {
    const a = await login("a");
    const CLIPS = `cometrix:clips:${J}`;
    await put(
      { key: CLIPS, value: JSON.stringify([{ id: "x", name: "", start: 5, end: 9 }]) },
      a.token,
    );
    const res = await put(
      {
        key: CLIPS.toUpperCase().replace("COMETRIX:CLIPS:", "cometrix:clips:"),
        value: JSON.stringify([{ id: "y", name: "b", start: 1, end: 2 }]),
        merge: true,
      },
      a.token,
    );
    expect(JSON.parse((await res.json()).value).map((c: { id: string }) => c.id)).toEqual([
      "y",
      "x",
    ]);
    const SAVED = "cometrix-saved-filters";
    const f = (name: string) => ({ name, filter: { q: [name] }, terms: [] });
    await put({ key: SAVED, value: JSON.stringify([f("a")]) }, a.token);
    await put({ key: SAVED, value: JSON.stringify([f("a"), f("b")]), merge: true }, a.token);
    const saved = JSON.parse((await (await get(SAVED, a.token)).json()).value);
    expect(saved.map((x: { name: string }) => x.name)).toEqual(["a", "b"]);
  });

  test("引き継ぎ：アカウントに何もなければブラウザの分をそのまま", async () => {
    const a = await login("a");
    const res = await put({ key: MEMO, value: "初めて", merge: true }, a.token);
    expect(await res.json()).toEqual({ value: "初めて" });
    expect(await db.select().from(userData)).toHaveLength(1);
  });

  test("ログインしていない・名前が違う・大きすぎる・よそのサイトからは断る", async () => {
    const a = await login("a");
    expect((await get(MEMO)).status).toBe(401);
    expect((await put({ key: MEMO, value: "x" })).status).toBe(401);
    expect((await get("cometrix-theme", a.token)).status).toBe(400);
    expect((await put({ key: "../x", value: "x" }, a.token)).status).toBe(400);
    expect((await put({ key: MEMO, value: 1 }, a.token)).status).toBe(400);
    expect((await put({ key: MEMO, value: "x".repeat(100_001) }, a.token)).status).toBe(413);
    expect((await put({ key: MEMO, value: "x" }, a.token, "https://evil.example")).status).toBe(
      403,
    );
    expect((await put({ key: MEMO, value: "x" }, a.token, null)).status).toBe(403);
    expect(await db.select().from(userData)).toHaveLength(0);
  });

  test("利用者を消すと保存した分も消える", async () => {
    const a = await login("a");
    await put({ key: "cometrix-saved-filters", value: "[]x" }, a.token);
    await db.delete(users);
    expect(await db.select().from(userData)).toHaveLength(0);
  });
});
