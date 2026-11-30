import { count, desc, eq } from "drizzle-orm";
import type { connect } from "../db/client";
import { jobs, userJobs } from "../db/schema";

/** 分析の履歴（#8）。ログインしている人が自分で始めた分析だけ（user_jobs）。 */

type Db = ReturnType<typeof connect>["db"];

export type HistoryItem = {
  id: string;
  platform: "youtube" | "twitch";
  status: "queued" | "running" | "done" | "failed";
  title: string;
  /** 動画 ID（サムネイル用）。分かっていなければ null */
  videoId: string | null;
  /** コメント数。分析が終わっていなければ null */
  totalComments: number | null;
  /** その人が分析を始めた日時 */
  analyzedAt: Date;
};

/** トップの「最近の分析」に出す件数（docs/screens/top.md） */
export const RECENT_LIMIT = 5;
/** マイページで最初に出す件数。それより前は［ほか n件］で開く */
export const HISTORY_PAGE = 20;
/** マイページで一度に出す上限 */
export const HISTORY_MAX = 500;

/** 自分の履歴を新しい順に。ほかの人の分析は入らない */
export async function listHistory(db: Db, userId: string, limit: number): Promise<HistoryItem[]> {
  const rows = await db
    .select({
      id: jobs.id,
      platform: jobs.platform,
      status: jobs.status,
      videoId: jobs.videoId,
      result: jobs.result,
      analyzedAt: userJobs.createdAt,
    })
    .from(userJobs)
    .innerJoin(jobs, eq(jobs.id, userJobs.jobId))
    .where(eq(userJobs.userId, userId))
    .orderBy(desc(userJobs.createdAt), desc(jobs.id))
    .limit(limit);
  return rows.map((r) => {
    const res = (r.status === "done" ? (r.result ?? {}) : {}) as {
      title?: unknown;
      videoId?: unknown;
      totalComments?: unknown;
    };
    return {
      id: r.id,
      platform: r.platform,
      status: r.status,
      title: typeof res.title === "string" ? res.title : "",
      videoId: typeof res.videoId === "string" ? res.videoId : r.videoId,
      totalComments: typeof res.totalComments === "number" ? res.totalComments : null,
      analyzedAt: r.analyzedAt,
    };
  });
}

/** 自分の履歴の件数 */
export async function countHistory(db: Db, userId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(userJobs)
    .innerJoin(jobs, eq(jobs.id, userJobs.jobId))
    .where(eq(userJobs.userId, userId));
  return row?.n ?? 0;
}

/** サムネイルの URL。YouTube だけ（Twitch のアーカイブは ID から絵を作れない） */
export function thumbnailUrl(item: Pick<HistoryItem, "platform" | "videoId">): string | null {
  if (item.platform !== "youtube" || !item.videoId) return null;
  if (!/^[\w-]{11}$/.test(item.videoId)) return null;
  return `https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`;
}

/** タイトルがないとき（分析中・失敗）の表示 */
export function historyLabel(item: Pick<HistoryItem, "status" | "title">): string {
  if (item.title) return item.title;
  if (item.status === "failed") return "分析できませんでした";
  if (item.status === "done") return "（タイトルなし）";
  return "分析中…";
}
