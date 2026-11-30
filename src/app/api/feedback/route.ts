import { parseFeedback, sendFeedback } from "../../../lib/feedback";
import { checkRate, clientKey } from "../../../lib/limits";
import { isSameOrigin } from "../../../lib/origin";

export const dynamic = "force-dynamic";

/** 1 つの接続元から 1 時間に送れる数（いたずらで Issue が増えすぎないように） */
const LIMIT = { max: 5, windowMs: 60 * 60 * 1000 };
/** 全体で 1 日に受ける数（接続元を変えて送りつけられても、公開の課題一覧があふれないように） */
const DAILY = { max: 30, windowMs: 24 * 60 * 60 * 1000 };

/** 問い合わせ・不具合報告を受けて GitHub の Issue にする（#81） */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  let input: unknown;
  try {
    input = await req.json();
  } catch {
    return Response.json({ error: "内容を読めませんでした。" }, { status: 400 });
  }
  // 人には見えない欄。機械が埋めて送ってきたものは、届いたふりをして捨てる
  if (input && typeof input === "object" && (input as { hp_url?: unknown }).hp_url) {
    return Response.json({ ok: true });
  }
  const parsed = parseFeedback(input);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const rate = checkRate(`feedback:${clientKey(req.headers)}`, Date.now(), LIMIT);
  const daily = rate.ok ? checkRate("feedback:all", Date.now(), DAILY) : rate;
  if (!daily.ok) {
    return Response.json(
      { error: "続けて送られています。時間をおいてからお試しください。" },
      { status: 429, headers: { "retry-after": String(daily.retryAfterSec) } },
    );
  }
  const result = await sendFeedback(parsed.value);
  if (result === "sent") return Response.json({ ok: true });
  if (result === "failed") console.error("feedback: GitHub に送れませんでした");
  return Response.json(
    { error: "今は受け付けられません。下の連絡先のメールでお送りください。" },
    { status: 503 },
  );
}
