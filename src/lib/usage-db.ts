import { desc, gte, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type * as schema from "../db/schema";
import { usageCounts } from "../db/schema";
import { tokyoDay, type UsageEvent } from "./usage";

type Db = PostgresJsDatabase<typeof schema>;

/** 操作を1回数える（その日・その操作の行を1増やす） */
export async function countUsage(db: Db, name: UsageEvent, now = new Date()) {
  await db
    .insert(usageCounts)
    .values({ day: tokyoDay(now), name, count: 1 })
    .onConflictDoUpdate({
      target: [usageCounts.day, usageCounts.name],
      set: { count: sql`${usageCounts.count} + 1` },
    });
}

/** 直近 days 日の、操作ごとの合計（多い順） */
export async function usageTotals(db: Db, days = 30, now = new Date()) {
  const since = tokyoDay(new Date(now.getTime() - (days - 1) * 86_400_000));
  const total = sql<number>`sum(${usageCounts.count})::int`;
  return db
    .select({ name: usageCounts.name, count: total })
    .from(usageCounts)
    .where(gte(usageCounts.day, since))
    .groupBy(usageCounts.name)
    .orderBy(desc(total));
}
