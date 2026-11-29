import { and, eq } from "drizzle-orm";
import type { connect } from "../db/client";
import { userData } from "../db/schema";
import { type DataKind, mergeData } from "./user-data";

/** アカウントに保存したもの（#71）の読み書き。必ずログインしている人の ID で絞る */

type Db = ReturnType<typeof connect>["db"];

export async function readData(db: Db, userId: string, key: string): Promise<string | null> {
  const [row] = await db
    .select({ value: userData.value })
    .from(userData)
    .where(and(eq(userData.userId, userId), eq(userData.key, key)));
  return row?.value ?? null;
}

/** 置き換える。null か空なら消す */
export async function writeData(
  db: Db,
  userId: string,
  key: string,
  value: string | null,
): Promise<void> {
  if (value === null || value === "") {
    await db.delete(userData).where(and(eq(userData.userId, userId), eq(userData.key, key)));
    return;
  }
  await db
    .insert(userData)
    .values({ userId, key, value })
    .onConflictDoUpdate({
      target: [userData.userId, userData.key],
      set: { value, updatedAt: new Date() },
    });
}

/** ブラウザに残っていた分を引き継ぐ。合わせた結果を返す（同時に2つ来ても片方を落とさないよう行を押さえる） */
export async function mergeIntoAccount(
  db: Db,
  userId: string,
  key: string,
  kind: DataKind,
  local: string,
): Promise<string> {
  return db.transaction(async (tx) => {
    // 行がないと FOR UPDATE で押さえられないので、先に空の行を作ってから押さえる（2つの端末が同時に引き継いでも片方を落とさない）
    await tx.insert(userData).values({ userId, key, value: "" }).onConflictDoNothing();
    const [row] = await tx
      .select({ value: userData.value })
      .from(userData)
      .where(and(eq(userData.userId, userId), eq(userData.key, key)))
      .for("update");
    const merged = mergeData(kind, row?.value ?? null, local);
    await writeData(tx as unknown as Db, userId, key, merged);
    return merged;
  });
}
