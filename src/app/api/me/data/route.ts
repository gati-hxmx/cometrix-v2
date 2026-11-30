import { readCookie } from "../../../../auth/google";
import { readSession, SESSION_COOKIE } from "../../../../auth/session";
import { getDb } from "../../../../db/client";
import { requestOrigin } from "../../../../lib/origin";
import { dataKind, VALUE_MAX } from "../../../../lib/user-data";
import { mergeIntoAccount, readData, writeData } from "../../../../lib/user-data-db";

export const dynamic = "force-dynamic";

const fail = (status: number, code: string) => Response.json({ error: { code } }, { status });

async function sessionUser(req: Request) {
  const token = readCookie(req.headers.get("cookie"), SESSION_COOKIE);
  if (!token) return null;
  return readSession(getDb(), token);
}

/** アカウントに保存したもの（#71）を読む。ログインしていなければ 401（ブラウザに保存する） */
export async function GET(req: Request) {
  const key = (new URL(req.url).searchParams.get("key") ?? "").toLowerCase();
  if (!dataKind(key)) return fail(400, "bad_key");
  const user = await sessionUser(req);
  if (!user) return fail(401, "unauthorized");
  return Response.json(
    { value: await readData(getDb(), user.id, key) },
    { headers: { "cache-control": "no-store" } },
  );
}

/**
 * 保存する（#71）。{ key, value }。value が null か空なら消す。
 * merge が true のときは、ブラウザに残っていた分を引き継ぐ（アカウントの分と合わせ、結果を返す）。
 * よそのサイトからの送信（Origin が違う）は断る。
 */
export async function PUT(req: Request) {
  if (req.headers.get("origin") !== requestOrigin(req.headers)) return fail(403, "forbidden");
  let body: { key?: unknown; value?: unknown; merge?: unknown };
  try {
    body = await req.json();
  } catch {
    return fail(400, "bad_body");
  }
  // 大文字の分析の ID でも同じ行にする
  const key = typeof body.key === "string" ? body.key.toLowerCase() : "";
  const kind = dataKind(key);
  if (!kind) return fail(400, "bad_key");
  const value = body.value;
  if (value !== null && typeof value !== "string") return fail(400, "bad_value");
  if (typeof value === "string" && value.length > VALUE_MAX) return fail(413, "too_large");
  if (body.merge === true && typeof value !== "string") return fail(400, "bad_value");
  const user = await sessionUser(req);
  if (!user) return fail(401, "unauthorized");
  const db = getDb();
  if (body.merge === true && typeof value === "string")
    return Response.json({ value: await mergeIntoAccount(db, user.id, key, kind, value) });
  await writeData(db, user.id, key, value);
  return Response.json({ value: value === "" ? null : value });
}
