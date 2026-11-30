import { describe, expect, test, vi } from "vitest";

// DB の応答を差し替える。vi.fn の記録を通さず、失敗の Promise をそのまま返す
let execute: () => Promise<unknown> = async () => [];
vi.mock("../src/db/client", () => ({ getDb: () => ({ execute: () => execute() }) }));

describe("ヘルスチェック（#12）", () => {
  test("DB に届けば 200 と ok", async () => {
    execute = async () => [];
    const { GET } = await import("../src/app/api/health/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  test("DB に届かなければ 503（デプロイは前の版に戻す）", async () => {
    execute = async () => {
      throw new Error("down");
    };
    const { GET } = await import("../src/app/api/health/route");
    const res = await GET();
    expect(res.status).toBe(503);
    expect((await res.json()).ok).toBe(false);
  });
});
