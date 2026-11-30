import { beforeEach, describe, expect, test, vi } from "vitest";
import { buildIssue, parseFeedback, redact, sendFeedback } from "../src/lib/feedback";
import { resetRateLimits } from "../src/lib/limits";

// 問い合わせ・不具合報告が Issue になるまで（#81）

describe("parseFeedback", () => {
  test("種類・内容・画面を受け取る。画面は道筋だけ残す", () => {
    const r = parseFeedback({
      kind: "bug",
      message: "  グラフが出ません  ",
      page: "/analysis/abc?t=1",
    });
    expect(r).toEqual({
      ok: true,
      value: { kind: "bug", message: "グラフが出ません", page: "/analysis/abc" },
    });
  });
  test("知らない種類・短すぎる・長すぎる内容は断る", () => {
    expect(parseFeedback({ kind: "x", message: "あいうえおか" }).ok).toBe(false);
    expect(parseFeedback({ kind: "bug", message: "あい" }).ok).toBe(false);
    expect(parseFeedback({ kind: "bug", message: "あ".repeat(2001) }).ok).toBe(false);
    expect(parseFeedback(null).ok).toBe(false);
  });
  test("よそのサイトの URL や変な文字の画面は捨てる", () => {
    const page = (p: unknown) => {
      const r = parseFeedback({ kind: "idea", message: "ここをこうして", page: p });
      return r.ok ? r.value.page : "error";
    };
    expect(page("https://evil.example/")).toBeNull();
    expect(page("/a<script>")).toBeNull();
    expect(page(123)).toBeNull();
    expect(page("/compare")).toBe("/compare");
  });
});

describe("redact と buildIssue", () => {
  test("メールアドレスと電話番号を伏せる", () => {
    expect(redact("返事は taro.yamada+x@example.co.jp まで")).toBe(
      "返事は ［メールアドレスは伏せました］ まで",
    );
    expect(redact("090-1234-5678 か 03 1234 5678 か +81 90 1234 5678")).toBe(
      "［電話番号は伏せました］ か ［電話番号は伏せました］ か ［電話番号は伏せました］",
    );
    // 配信の URL や時刻は消さない
    expect(redact("https://youtu.be/aaaaaaaaaaa の 1:23:45 で止まる")).toBe(
      "https://youtu.be/aaaaaaaaaaa の 1:23:45 で止まる",
    );
  });
  test("題は種類と1行目、本文はコードの枠の中。ラベルは feedback", () => {
    const issue = buildIssue({
      kind: "bug",
      message: "\n@someone 見て\n```\n## 見出し\nmail: a@b.jp",
      page: "/analysis/x",
    });
    expect(issue.title).toBe("［うまく動かない］@someone 見て");
    expect(issue.labels).toEqual(["feedback"]);
    expect(issue.body).toContain("- 送った画面：`/analysis/x`");
    expect(issue.body).not.toContain("a@b.jp");
    // 枠を閉じる ``` を中に入れさせない（枠の外に出て @ の呼び出しが効くのを防ぐ）
    expect(issue.body.match(/```/g)).toHaveLength(2);
    expect(issue.body.trimEnd().endsWith("```")).toBe(true);
  });
  test("長い1行目は 40 文字で切る", () => {
    expect(buildIssue({ kind: "other", message: "あ".repeat(50), page: null }).title).toBe(
      `［そのほか］${"あ".repeat(40)}…`,
    );
  });
});

describe("sendFeedback", () => {
  const f = { kind: "idea" as const, message: "ランキングを週ごとに", page: null };
  test("トークンが無ければ送らない", async () => {
    let called = false;
    const fake = (async () => {
      called = true;
      return new Response("{}");
    }) as typeof fetch;
    expect(await sendFeedback(f, { token: "" }, fake)).toBe("not-configured");
    expect(called).toBe(false);
  });
  test("GitHub の Issue の API にトークンつきで送る", async () => {
    let url = "";
    let init: RequestInit | undefined;
    const fake = (async (u: string | URL | Request, i?: RequestInit) => {
      url = String(u);
      init = i;
      return new Response("{}", { status: 201 });
    }) as typeof fetch;
    expect(await sendFeedback(f, { token: "t0k", repo: "o/r" }, fake)).toBe("sent");
    expect(url).toBe("https://api.github.com/repos/o/r/issues");
    expect((init?.headers ?? {}) as Record<string, string>).toMatchObject({
      authorization: "Bearer t0k",
    });
    expect(JSON.parse(String(init?.body)).labels).toEqual(["feedback"]);
  });
  test("GitHub が断ったり届かなかったりしたら failed", async () => {
    const no = (async () => new Response("{}", { status: 401 })) as typeof fetch;
    const down = (async () => {
      throw new Error("network");
    }) as typeof fetch;
    expect(await sendFeedback(f, { token: "t" }, no)).toBe("failed");
    expect(await sendFeedback(f, { token: "t" }, down)).toBe("failed");
  });
});

describe("POST /api/feedback", () => {
  const sent: unknown[] = [];
  beforeEach(() => {
    resetRateLimits();
    sent.length = 0;
    vi.stubEnv("FEEDBACK_GITHUB_TOKEN", "t0k");
    vi.stubEnv("APP_ORIGIN", "https://cometrix.example");
    vi.stubGlobal("fetch", async (_u: unknown, i?: RequestInit) => {
      sent.push(JSON.parse(String(i?.body)));
      return new Response("{}", { status: 201 });
    });
  });
  const post = async (body: unknown, origin = "https://cometrix.example", ip = "1.2.3.4") => {
    const { POST } = await import("../src/app/api/feedback/route");
    return POST(
      new Request("https://cometrix.example/api/feedback", {
        method: "POST",
        headers: { origin, "x-real-ip": ip, "content-type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );
  };

  test("届いた内容が feedback の Issue になる", async () => {
    const res = await post({ kind: "bug", message: "グラフが出ません", page: "/analysis/a" });
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      title: "［うまく動かない］グラフが出ません",
      labels: ["feedback"],
    });
  });
  test("よそのサイトからは断る", async () => {
    const res = await post({ kind: "bug", message: "グラフが出ません" }, "https://evil.example");
    expect(res.status).toBe(403);
    expect(sent).toHaveLength(0);
  });
  test("中身がおかしければ 400 で、理由の一言を返す", async () => {
    expect((await post("{")).status).toBe(400);
    const res = await post({ kind: "bug", message: "" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("内容を書いてください。");
  });
  test("見えない欄が埋まっていたら、届いたふりをして送らない", async () => {
    const res = await post({ kind: "bug", message: "グラフが出ません", website: "http://spam" });
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(0);
  });
  test("同じ接続元から1時間に6回目は断る", async () => {
    for (let i = 0; i < 5; i++)
      expect((await post({ kind: "idea", message: `要望その${i}` })).status).toBe(200);
    expect((await post({ kind: "idea", message: "要望その6" })).status).toBe(429);
    expect(
      (await post({ kind: "idea", message: "別の人の要望" }, undefined, "5.6.7.8")).status,
    ).toBe(200);
  });
  test("トークンが無いときは 503 で、メールを案内する", async () => {
    vi.stubEnv("FEEDBACK_GITHUB_TOKEN", "");
    const res = await post({ kind: "bug", message: "グラフが出ません" });
    expect(res.status).toBe(503);
    expect(sent).toHaveLength(0);
  });
});
