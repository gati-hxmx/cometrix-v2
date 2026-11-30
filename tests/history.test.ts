import { describe, expect, it } from "vitest";
import { historyLabel, thumbnailUrl } from "../src/lib/history";

describe("履歴の表示（#8）", () => {
  it("サムネイルは YouTube の正しい形の動画 ID だけ", () => {
    expect(thumbnailUrl({ platform: "youtube", videoId: "dQw4w9WgXcQ" })).toBe(
      "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg",
    );
    expect(thumbnailUrl({ platform: "youtube", videoId: null })).toBeNull();
    expect(thumbnailUrl({ platform: "youtube", videoId: "../x" })).toBeNull();
    expect(thumbnailUrl({ platform: "twitch", videoId: "123456789" })).toBeNull();
  });
  it("タイトルがないときは状態を出す", () => {
    expect(historyLabel({ status: "done", title: "配信" })).toBe("配信");
    expect(historyLabel({ status: "running", title: "" })).toBe("分析中…");
    expect(historyLabel({ status: "queued", title: "" })).toBe("分析中…");
    expect(historyLabel({ status: "failed", title: "" })).toBe("分析できませんでした");
    expect(historyLabel({ status: "done", title: "" })).toBe("（タイトルなし）");
  });
});
