import { readCookie } from "../../../../auth/google";
import { readSession, SESSION_COOKIE } from "../../../../auth/session";
import { getDb } from "../../../../db/client";
import { followMax } from "../../../../lib/channel-follow";
import { follow, unfollow } from "../../../../lib/channel-follow-db";
import { CHANNEL_ID } from "../../../../lib/channel-rank-db";
import { requestOrigin } from "../../../../lib/origin";

export const dynamic = "force-dynamic";

const fail = (status: number, code: string, message?: string) =>
  Response.json({ error: { code, message } }, { status });

/** 登録（POST）と解除（DELETE）。{ channelId }。ログインが要る。よそのサイトからの送信は断る（#73） */
async function handle(req: Request, op: "follow" | "unfollow") {
  if (req.headers.get("origin") !== requestOrigin(req.headers)) return fail(403, "forbidden");
  const token = readCookie(req.headers.get("cookie"), SESSION_COOKIE);
  const user = token ? await readSession(getDb(), token) : null;
  if (!user) return fail(401, "unauthorized");
  const body = (await req.json().catch(() => null)) as { channelId?: unknown } | null;
  const channelId = typeof body?.channelId === "string" ? body.channelId : "";
  if (!CHANNEL_ID.test(channelId)) return fail(400, "bad_channel");
  if (op === "unfollow") {
    await unfollow(getDb(), user.id, channelId);
    return Response.json({ following: false });
  }
  const r = await follow(getDb(), user.id, channelId);
  if (!r.ok)
    return r.code === "limit"
      ? fail(
          409,
          "limit",
          `登録できるのは ${followMax()} チャンネルまでです。マイページで減らせます。`,
        )
      : r.code === "unknown"
        ? fail(404, "unknown_channel", "分析したことのあるチャンネルだけ登録できます。")
        : fail(400, "bad_channel");
  return Response.json({ following: true });
}

export const POST = (req: Request) => handle(req, "follow");
export const DELETE = (req: Request) => handle(req, "unfollow");
