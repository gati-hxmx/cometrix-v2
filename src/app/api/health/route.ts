import { sql } from "drizzle-orm";
import { getDb } from "../../../db/client";

export const dynamic = "force-dynamic";

/** 動いているかの確認（デプロイの入れ替え・監視が使う、#12）。DB に届かなければ 503 */
export async function GET() {
  try {
    await getDb().execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, error: "db" }, { status: 503 });
  }
}
