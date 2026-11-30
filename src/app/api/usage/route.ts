import { getDb } from "../../../db/client";
import { checkRate, clientKey } from "../../../lib/limits";
import { isSameOrigin } from "../../../lib/origin";
import { isUsageEvent } from "../../../lib/usage";
import { countUsage } from "../../../lib/usage-db";

export const dynamic = "force-dynamic";

/** 1 つの接続元から 1 分に数える回数（連打で数字をふくらませないように） */
const LIMIT = { max: 30, windowMs: 60 * 1000 };

/** 主な操作を1回数える（#81）。だれが送ったかは記録しない */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return new Response(null, { status: 403 });
  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  if (!isUsageEvent(body?.name)) return new Response(null, { status: 400 });
  // 連打の数えにだけ接続元を使い（メモリの中だけ）、DB には書かない
  if (!checkRate(`usage:${clientKey(req.headers)}`, Date.now(), LIMIT).ok) {
    return new Response(null, { status: 429 });
  }
  try {
    await countUsage(getDb(), body.name);
  } catch {
    // 数えられなくても、使う人の操作には関係ないので画面には返さない（見張りが拾えるよう記録だけ残す。接続元は書かない）
    console.error("usage: 回数を数えられませんでした");
  }
  return new Response(null, { status: 204 });
}
