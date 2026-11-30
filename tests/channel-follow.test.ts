import { describe, expect, it } from "vitest";
import { jstDayStart, type Listed, nextCheckAt, pickNew } from "../src/lib/channel-follow";

const v = (id: string, ended = true): Listed => ({ videoId: id, url: `u/${id}`, ended });

describe("新着の見つけ方（#73）", () => {
  it("見たことのない終わった配信だけを、新しい順に上限まで", () => {
    const r = pickNew([v("e"), v("d"), v("c"), v("b"), v("a")], new Set(["c"]), 2);
    expect(r.analyze.map((x) => x.videoId)).toEqual(["e", "d"]);
    // 上限より古い新着は「見た」にするだけ
    expect(r.skip.map((x) => x.videoId)).toEqual(["b", "a"]);
  });
  it("ライブ中・予定は触らない（次の見回りでまた見る）", () => {
    const r = pickNew([v("live", false), v("x")], new Set(), 3);
    expect(r.analyze.map((x) => x.videoId)).toEqual(["x"]);
    expect(r.skip).toEqual([]);
  });
  it("同じ配信が2回並んでも1回だけ", () => {
    expect(pickNew([v("a"), v("a")], new Set(), 3).analyze).toHaveLength(1);
  });
  it("全部見たことがあれば何もしない", () => {
    expect(pickNew([v("a")], new Set(["a"]), 3)).toEqual({ analyze: [], skip: [] });
  });
});

describe("見回りの間隔（#73）", () => {
  const at = new Date("2026-11-29T00:00:00Z");
  it("まだ見ていなければ今すぐ", () => {
    expect(nextCheckAt(null, 0, 30).getTime()).toBe(0);
  });
  it("30分ごと。失敗が続くと倍ずつ空け、16倍で止める", () => {
    expect(nextCheckAt(at, 0, 30).toISOString()).toBe("2026-11-29T00:30:00.000Z");
    expect(nextCheckAt(at, 2, 30).toISOString()).toBe("2026-11-29T02:00:00.000Z");
    expect(nextCheckAt(at, 9, 30).toISOString()).toBe("2026-11-29T08:00:00.000Z");
  });
});

describe("1日の数え方（#73）", () => {
  it("日本時間の 0 時で区切る", () => {
    // 日本時間 11/29 08:59 → 11/29 0時（UTC 11/28 15:00）
    expect(jstDayStart(new Date("2026-11-28T23:59:00Z")).toISOString()).toBe(
      "2026-11-28T15:00:00.000Z",
    );
    // 日本時間 11/29 00:00 ちょうど
    expect(jstDayStart(new Date("2026-11-28T15:00:00Z")).toISOString()).toBe(
      "2026-11-28T15:00:00.000Z",
    );
    // 日本時間 11/28 23:59
    expect(jstDayStart(new Date("2026-11-28T14:59:00Z")).toISOString()).toBe(
      "2026-11-27T15:00:00.000Z",
    );
  });
});
