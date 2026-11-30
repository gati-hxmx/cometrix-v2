// 問い合わせ・不具合報告（#81）。届いた内容を GitHub の Issue（ラベル feedback）にする。
// リポジトリは公開なので、メールアドレス・電話番号は Issue に書く前に伏せる。返事が要る方には連絡先のメールを案内する。

export const FEEDBACK_KINDS = [
  { key: "bug", name: "うまく動かない" },
  { key: "question", name: "使い方の質問" },
  { key: "idea", name: "こうしてほしい" },
  { key: "other", name: "そのほか" },
] as const;

export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]["key"];

export const FEEDBACK_MIN = 5;
export const FEEDBACK_MAX = 2000;

export type Feedback = { kind: FeedbackKind; message: string; page: string | null };

/** 画面から届いた中身を確かめる。だめなときは画面に出す一言を返す */
export function parseFeedback(
  input: unknown,
): { ok: true; value: Feedback } | { ok: false; error: string } {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const kind = FEEDBACK_KINDS.find((k) => k.key === o.kind)?.key;
  if (!kind) return { ok: false, error: "種類を選んでください。" };
  const message = typeof o.message === "string" ? o.message.trim() : "";
  if (message.length < FEEDBACK_MIN) return { ok: false, error: "内容を書いてください。" };
  if (message.length > FEEDBACK_MAX)
    return { ok: false, error: `${FEEDBACK_MAX.toLocaleString("ja-JP")}文字までにしてください。` };
  return { ok: true, value: { kind, message, page: safePage(o.page) } };
}

/** どの画面から来たか。このサイトの道筋（/analysis/… など）だけを残し、? 以降は捨てる */
function safePage(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const path = v.split(/[?#]/)[0];
  return /^\/[A-Za-z0-9/_-]{0,200}$/.test(path) ? path : null;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// 日本の電話番号（ハイフン・空白あり／なし、+81 から始まるもの）
const PHONE = /(?:\+81[\s-]?|\b0)\d{1,4}[\s-]?\d{1,4}[\s-]?\d{3,4}\b/g;

/** メールアドレスと電話番号を伏せる */
export function redact(text: string): string {
  return text
    .replace(EMAIL, "［メールアドレスは伏せました］")
    .replace(PHONE, "［電話番号は伏せました］");
}

/** Issue の題と本文。本文はコードの枠に入れ、@ の呼び出しやリンクの埋め込みが効かないようにする */
export function buildIssue(f: Feedback): { title: string; body: string; labels: string[] } {
  const kindName = FEEDBACK_KINDS.find((k) => k.key === f.kind)?.name ?? f.kind;
  const text = redact(f.message).replace(/`{3,}/g, "``");
  const first =
    text
      .split("\n")
      .find((l) => l.trim())
      ?.trim() ?? "";
  const short = first.length > 40 ? `${first.slice(0, 40)}…` : first;
  return {
    title: `［${kindName}］${short}`,
    body: [
      "画面の問い合わせフォームから届きました（#81）。メールアドレス・電話番号は自動で伏せています。",
      "",
      `- 種類：${kindName}`,
      `- 送った画面：${f.page ? `\`${f.page}\`` : "わからない"}`,
      "",
      "```text",
      text,
      "```",
    ].join("\n"),
    labels: ["feedback"],
  };
}

/** GitHub に Issue を作る。トークンが無いときは送らずに false */
export async function sendFeedback(
  f: Feedback,
  env: { token?: string; repo?: string } = {
    token: process.env.FEEDBACK_GITHUB_TOKEN,
    repo: process.env.FEEDBACK_REPO,
  },
  fetchImpl: typeof fetch = fetch,
): Promise<"sent" | "not-configured" | "failed"> {
  const token = env.token?.trim();
  if (!token) return "not-configured";
  const repo = env.repo?.trim() || "gati-hxmx/cometrix-v2";
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return "not-configured";
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "content-type": "application/json",
        "user-agent": "cometrix-feedback",
      },
      body: JSON.stringify(buildIssue(f)),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
