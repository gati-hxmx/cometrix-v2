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

/**
 * どの画面から来たか。このサイトの道筋だけを残し、? 以降は捨てる。
 * 共有リンク（/s/鍵）・分析・チャンネルの ID は公開の Issue に出さず、画面の種類だけにする
 */
function safePage(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const path = v.split(/[?#]/)[0];
  if (!/^\/[A-Za-z0-9/_-]{0,200}$/.test(path)) return null;
  return path.replace(/^\/(s|analysis|channel)\/.+$/, "/$1/…");
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// 日本の電話番号。区切りはハイフン・長音・空白・点・かっこ。URL や動画の ID の中の数字は対象にしない
const SEP = "[\\s\\-.ー−‐–—()]?";
const PHONE = new RegExp(
  `(?<![\\w/=-])(?:\\+81${SEP}(?:\\(0\\))?${SEP}|\\(?0)\\d{1,4}\\)?${SEP}\\d{1,4}\\)?${SEP}\\d{3,4}(?![\\w-])`,
  "g",
);

/** 日本の電話番号の桁数（0 から始めて 10〜11 桁、+81 なら 81 のあと 9〜10 桁） */
function isPhoneLength(m: string): boolean {
  const digits = m.replace(/\D/g, "");
  if (m.startsWith("+81")) {
    const rest = digits.slice(2).replace(/^0/, "");
    return rest.length >= 9 && rest.length <= 10;
  }
  return digits.length >= 10 && digits.length <= 11;
}

/** メールアドレスと電話番号を伏せる。全角の数字・＠も半角にそろえてから探す */
export function redact(text: string): string {
  return text
    .normalize("NFKC")
    .replace(EMAIL, "［メールアドレスは伏せました］")
    .replace(PHONE, (m) => (isPhoneLength(m) ? "［電話番号は伏せました］" : m));
}

/** Issue の題と本文。本文はコードの枠に入れ、@ の呼び出しやリンクの埋め込みが効かないようにする */
export function buildIssue(f: Feedback): { title: string; body: string; labels: string[] } {
  const kindName = FEEDBACK_KINDS.find((k) => k.key === f.kind)?.name ?? f.kind;
  const text = redact(f.message).replace(/`{3,}/g, "``");
  // 題では @ と # を全角にして、呼び出し・Issue へのリンクにしない。絵文字を途中で切らないよう文字単位で数える
  const line = text.split("\n").find((l) => l.trim()) ?? "";
  const first = line.trim().replace(/@/g, "＠").replace(/#/g, "＃");
  const chars = Array.from(first);
  const short = chars.length > 40 ? `${chars.slice(0, 40).join("")}…` : first;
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
