import { describe, expect, it } from "vitest";
import {
  channelPath,
  parseStartSec,
  type RankInput,
  rankScenes,
  rankStreams,
} from "../src/lib/channel-rank";

const s = (
  id: string,
  lastBucketSec: number,
  counts: Record<number, number>,
  streamedAt = 0,
): RankInput => ({
  jobId: id,
  title: `配信 ${id}`,
  platform: "youtube",
  videoId: null,
  streamedAt,
  lastBucketSec,
  buckets: Object.entries(counts).map(([sec, count]) => ({ startSec: Number(sec), count })),
});

describe("配信ごとの順位（#72）", () => {
  it("1分あたりで並べる。長いだけの配信は上に来ない", () => {
    // 短い：10分で 600 件＝60/分。長い：100分で 3000 件＝30/分
    const short = s("short", 570, { 0: 300, 300: 300 });
    const long = s("long", 5970, { 0: 1500, 3000: 1500 });
    const r = rankStreams([long, short]);
    expect(r.map((x) => x.jobId)).toEqual(["short", "long"]);
    expect(r[0]).toMatchObject({ perMin: 60, total: 600, peak: 300, durationSec: 600 });
    expect(r[1].perMin).toBe(30);
  });
  it("同じなら新しい配信を先に。コメントが 0 の配信は入れない", () => {
    const a = s("a", 30, { 0: 10 }, 100);
    const b = s("b", 30, { 0: 10 }, 200);
    const empty = s("e", 30, {});
    expect(rankStreams([a, empty, b]).map((x) => x.jobId)).toEqual(["b", "a"]);
  });
});

describe("場面ごとの順位（#72）", () => {
  it("その配信のいつもの何倍かで並べる。数が多いだけの山は上に来ない", () => {
    // 人気の配信：いつも 100 前後、山 300（3倍）。昔の配信：いつも 10、山 60（6倍）
    const big: Record<number, number> = {};
    for (let t = 0; t < 600; t += 30) big[t] = 100;
    big[300] = 300;
    const small: Record<number, number> = {};
    for (let t = 0; t < 600; t += 30) small[t] = 10;
    small[120] = 60;
    const r = rankScenes([s("big", 570, big), s("small", 570, small)]);
    expect(r[0]).toMatchObject({ jobId: "small", startSec: 120, count: 60 });
    expect(r[0].ratio).toBeCloseTo(60 / 12.5, 1);
    expect(r[1]).toMatchObject({ jobId: "big", startSec: 300, count: 300 });
    expect(r[1].ratio).toBeCloseTo(300 / 110, 1);
  });
  it("0 の区間もいつもに数える（コメントのない時間が長い配信の山を小さく見せない）", () => {
    // 10分のうち 1 区間だけ 30 件：いつも＝30/20＝1.5、山は 20 倍
    const r = rankScenes([s("x", 570, { 270: 30 })]);
    expect(r).toEqual([expect.objectContaining({ startSec: 270, count: 30, ratio: 20 })]);
  });
  it("いつもが 30 秒に 1 件より少ないときは 1 件とみなす（笑いのように数が少ないとき）", () => {
    // 100 分で笑い 3 件だけ：いつも 0.015 → 1 とみなし、3 倍
    const r = rankScenes([s("few", 5970, { 600: 3 })]);
    expect(r[0].ratio).toBe(3);
  });
  it("上限で切る", () => {
    const many = Array.from({ length: 10 }, (_, i) => {
      const c: Record<number, number> = {};
      for (let t = 0; t < 3000; t += 30) c[t] = 5;
      for (let k = 0; k < 10; k++) c[k * 300] = 20 + k + i;
      return s(`j${i}`, 2970, c);
    });
    expect(rankScenes(many, 7)).toHaveLength(7);
  });
});

describe("画面の URL と時刻（#72）", () => {
  it("チャンネルの ID の形のときだけ URL にする", () => {
    expect(channelPath("youtube:UCabcdefghij12345")).toBe("/channel/youtube/UCabcdefghij12345");
    expect(channelPath("twitch:12345")).toBe("/channel/twitch/12345");
    expect(channelPath("youtube:../x")).toBeNull();
    expect(channelPath("twitch:abc")).toBeNull();
    expect(channelPath(undefined)).toBeNull();
  });
  it("?t= は 0〜48時間の整数だけ", () => {
    expect(parseStartSec("0")).toBe(0);
    expect(parseStartSec("3600")).toBe(3600);
    expect(parseStartSec("172801")).toBeNull();
    expect(parseStartSec("-5")).toBeNull();
    expect(parseStartSec("1.5")).toBeNull();
    expect(parseStartSec(["1"])).toBeNull();
  });
});
