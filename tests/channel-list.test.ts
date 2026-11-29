import { describe, expect, it } from "vitest";
import {
  channelListArgs,
  parseChannelList,
  parseTwitchArchives,
  twitchLister,
} from "../src/worker/channel-list";

describe("登録したチャンネルの一覧を読む（#73）", () => {
  it("yt-dlp には配信タブの新しい 10 本の ID と状態だけを出させる", () => {
    const args = channelListArgs("UCabcdefghijklmnopqrstuv");
    expect(args).toContain("--flat-playlist");
    expect(args.at(-1)).toBe("https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv/streams");
  });
  it("ライブ中・予定・処理中は ended にしない。形の合わない行は捨てる", () => {
    const out = parseChannelList(
      "aaaaaaaaaaa\twas_live\nbbbbbbbbbbb\tis_live\nccccccccccc\tis_upcoming\nddddddddddd\tNA\nbad\twas_live\neeeeeeeeeee\tpost_live\n",
    );
    expect(out.map((v) => [v.videoId, v.ended])).toEqual([
      ["aaaaaaaaaaa", true],
      ["bbbbbbbbbbb", false],
      ["ccccccccccc", false],
      ["ddddddddddd", true],
      ["eeeeeeeeeee", false],
    ]);
    expect(out[0].url).toBe("https://www.youtube.com/watch?v=aaaaaaaaaaa");
  });
  it("Twitch：ライブ中は、いちばん新しいアーカイブをまだ分析しない", () => {
    const v = [{ id: "2" }, { id: "1" }, { id: "x" }];
    expect(parseTwitchArchives(v, true).map((x) => [x.videoId, x.ended])).toEqual([
      ["2", false],
      ["1", true],
    ]);
    expect(parseTwitchArchives(v, false).every((x) => x.ended)).toBe(true);
  });
  it("Twitch：鍵が無ければ読まない（null）", async () => {
    expect(await twitchLister({}, async () => new Response("{}"))("twitch:1")).toBeNull();
  });
});
