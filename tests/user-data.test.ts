import { describe, expect, it } from "vitest";
import { loadValue, type StoreIo } from "../src/components/UserStore";
import { EMPTY_FILTER } from "../src/lib/chat-filter";
import { dataKind, mergeData } from "../src/lib/user-data";

const J = "0f4cd963-1111-4222-8333-444455556666";

describe("アカウントに保存する名前（#71）", () => {
  it("メモ・範囲（分析の ID 付き）と保存した絞り込みだけ", () => {
    expect(dataKind(`cometrix:memo:${J}`)).toBe("memo");
    expect(dataKind(`cometrix:clips:${J}`)).toBe("clips");
    expect(dataKind("cometrix-saved-filters")).toBe("saved");
    expect(dataKind(`cometrix:memo:${J.toUpperCase()}`)).toBe("memo");
    for (const bad of ["", "cometrix-theme", "cometrix:memo:abc", `cometrix:memo:${J}x`, `x${J}`])
      expect(dataKind(bad)).toBeNull();
  });
});

describe("ブラウザの分の引き継ぎ（#71）", () => {
  it("メモ：アカウントが空ならブラウザの分、違えば後ろに足す、同じなら1つ", () => {
    expect(mergeData("memo", null, "ブラウザ")).toBe("ブラウザ");
    expect(mergeData("memo", "", "ブラウザ")).toBe("ブラウザ");
    expect(mergeData("memo", "アカウント", "ブラウザ")).toBe("アカウント\n\nブラウザ");
    expect(mergeData("memo", "同じ", "同じ")).toBe("同じ");
    expect(mergeData("memo", "前 [1:00] 後", "[1:00]")).toBe("前 [1:00] 後");
    expect(mergeData("memo", "a".repeat(19_999), "bbb").length).toBe(20_000);
    // 絵文字の途中で切らない
    expect(mergeData("memo", "a".repeat(19_997), "😀").endsWith("\n\n")).toBe(true);
  });
  it("範囲：両方を合わせ、同じ ID はアカウントの方。始点の順", () => {
    const a = JSON.stringify([{ id: "1", name: "アカウント", start: 50, end: 60 }]);
    const l = JSON.stringify([
      { id: "1", name: "ブラウザ", start: 1, end: 2 },
      { id: "2", name: "", start: 10, end: 20 },
    ]);
    expect(JSON.parse(mergeData("clips", a, l))).toEqual([
      { id: "2", name: "", start: 10, end: 20 },
      { id: "1", name: "アカウント", start: 50, end: 60 },
    ]);
  });
  it("絞り込み：両方を合わせ、同じ名前はアカウントの方。上限 20", () => {
    const item = (name: string, q: string) => ({
      name,
      filter: { ...EMPTY_FILTER, q: [q] },
      terms: [],
    });
    const a = JSON.stringify([item("笑い", "草")]);
    const l = JSON.stringify([item("笑い", "w"), item("拍手", "88")]);
    const merged = JSON.parse(mergeData("saved", a, l));
    expect(merged.map((s: { name: string }) => s.name)).toEqual(["笑い", "拍手"]);
    expect(merged[0].filter.q).toEqual(["草"]);
    const many = JSON.stringify(Array.from({ length: 20 }, (_, i) => item(`a${i}`, "x")));
    expect(JSON.parse(mergeData("saved", many, l))).toHaveLength(20);
  });
});

describe("開いたときの読み方（#71）", () => {
  function io(local: Record<string, string>, account: Record<string, string>, failing = false) {
    const calls: string[] = [];
    const x: StoreIo = {
      readLocal: (k) => local[k] ?? null,
      writeLocal: (k, v) => {
        if (v === null) delete local[k];
        else local[k] = v;
        return true;
      },
      get: async (k) => {
        calls.push(`get ${k}`);
        if (failing) throw new Error("401");
        return account[k] ?? null;
      },
      put: async (k, v, merge) => {
        calls.push(`put ${k} ${merge ? "merge" : ""}`);
        if (failing) throw new Error("500");
        account[k] = mergeData("memo", account[k] ?? null, v ?? "");
        return account[k];
      },
    };
    return { x, calls };
  }
  const K = `cometrix:memo:${J}`;

  it("ログインしていなければブラウザだけ（アカウントには聞かない）", async () => {
    const { x, calls } = io({ [K]: "ブラウザ" }, {});
    expect(await loadValue(K, false, x)).toEqual({ value: "ブラウザ", where: "browser" });
    expect(calls).toEqual([]);
  });
  it("ログインしていて、ブラウザに残っていれば引き継いでブラウザから消す", async () => {
    const local: Record<string, string> = { [K]: "ブラウザ" };
    const account: Record<string, string> = { [K]: "アカウント" };
    const { x, calls } = io(local, account);
    expect(await loadValue(K, true, x)).toEqual({
      value: "アカウント\n\nブラウザ",
      where: "account",
    });
    expect(calls).toEqual([`put ${K} merge`]);
    expect(local[K]).toBeUndefined();
    expect(account[K]).toBe("アカウント\n\nブラウザ");
  });
  it("ログインしていて、ブラウザに無ければアカウントを読む", async () => {
    const { x } = io({}, { [K]: "アカウント" });
    expect(await loadValue(K, true, x)).toEqual({ value: "アカウント", where: "account" });
  });
  it("アカウントに届かなければブラウザの分を使い、消さない", async () => {
    const local: Record<string, string> = { [K]: "ブラウザ" };
    const { x } = io(local, {}, true);
    expect(await loadValue(K, true, x)).toEqual({ value: "ブラウザ", where: "browser" });
    expect(local[K]).toBe("ブラウザ");
  });
});

describe("保存の順番（#71）", () => {
  it("前の保存が遅くても、後から出した中身が最後に届く", async () => {
    const { queuedPut } = await import("../src/components/UserStore");
    const arrived: string[] = [];
    const send = (_k: string, v: string | null) =>
      new Promise<void>((resolve) =>
        setTimeout(
          () => {
            arrived.push(v ?? "");
            resolve();
          },
          v === "A" ? 30 : 1,
        ),
      );
    await Promise.all([queuedPut("k", "A", send), queuedPut("k", "B", send)]);
    expect(arrived).toEqual(["A", "B"]);
  });
  it("失敗しても次の保存は送る", async () => {
    const { queuedPut } = await import("../src/components/UserStore");
    const sent: string[] = [];
    const send = async (_k: string, v: string | null) => {
      sent.push(v ?? "");
      if (v === "x") throw new Error("500");
    };
    await expect(queuedPut("k2", "x", send)).rejects.toThrow();
    await queuedPut("k2", "y", send);
    expect(sent).toEqual(["x", "y"]);
  });
});
