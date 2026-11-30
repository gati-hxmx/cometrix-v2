import { cookieHeader, readCookie } from "../../../../auth/google";
import { readSession, SESSION_COOKIE } from "../../../../auth/session";
import { getDb } from "../../../../db/client";
import { deleteAccount } from "../../../../lib/account";
import { requestOrigin } from "../../../../lib/origin";

export const dynamic = "force-dynamic";

/**
 * 退会（#10）。POST だけ。よそのサイトからの送信（Origin が違う）は断る。
 * 消せたら Cookie を消して退会しましたの画面へ。ログインしていなければマイページ（ログインへ案内される）へ。
 */
export async function POST(req: Request) {
  const origin = requestOrigin(req.headers);
  if (req.headers.get("origin") !== origin)
    return Response.json({ error: { code: "forbidden" } }, { status: 403 });
  const token = readCookie(req.headers.get("cookie"), SESSION_COOKIE);
  const failed = () =>
    new Response(null, { status: 303, headers: { location: `${origin}/me?delete=failed` } });
  let user: Awaited<ReturnType<typeof readSession>> = null;
  try {
    user = token ? await readSession(getDb(), token) : null;
  } catch {
    return failed();
  }
  if (!user) return new Response(null, { status: 303, headers: { location: `${origin}/me` } });
  try {
    await deleteAccount(getDb(), user.id);
  } catch {
    return failed();
  }
  return new Response(null, {
    status: 303,
    headers: {
      location: `${origin}/goodbye`,
      "set-cookie": cookieHeader(SESSION_COOKIE, "", { path: "/", maxAgeSec: 0, origin }),
    },
  });
}
