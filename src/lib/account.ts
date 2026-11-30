import { eq } from "drizzle-orm";
import type { connect } from "../db/client";
import { users } from "../db/schema";

/**
 * 退会（#10）。利用者の行を消すと、外部キーの cascade で本人のものだけが消える：
 * ログインの鍵（sessions）・分析の履歴の紐づけ（user_jobs）・メモなど（user_data）・
 * 登録したチャンネル（channel_follows）・自動分析の知らせ（notices）。
 * 分析の結果（jobs とチャット）は動画ごとに1つで、ほかの人も見るので残す。
 */
type Db = ReturnType<typeof connect>["db"];

export async function deleteAccount(db: Db, userId: string): Promise<boolean> {
  const gone = await db.delete(users).where(eq(users.id, userId)).returning({ id: users.id });
  return gone.length > 0;
}
