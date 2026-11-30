import Link from "next/link";
import { type HistoryItem, historyLabel, thumbnailUrl } from "../lib/history";
import { HistoryThumb } from "./HistoryThumb";

/**
 * 分析の履歴の一覧（#8）。1件1行で、行全体を押すとその分析画面が開く（再分析はしない）。
 * compact：トップの「最近の分析」。コメント数（強調）＋タイトルだけ（docs/screens/top.md）。
 * それ以外：マイページ。サムネイル・タイトル・分析した日時・コメント数。
 */
export function HistoryList({
  items,
  compact = false,
  fresh,
}: {
  items: HistoryItem[];
  compact?: boolean;
  /** 自動で分析が終わって、まだ見ていない分析（#73）。メタの行の頭に「新着」の札 */
  fresh?: ReadonlySet<string>;
}) {
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {items.map((it, i) => (
        <li key={it.id} style={{ borderTop: i === 0 ? "none" : "1px solid var(--line)" }}>
          <Link
            href={`/analysis/${it.id}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              minHeight: 44,
              padding: compact ? "8px 0" : "10px 0",
              color: "var(--text)",
              textDecoration: "none",
              minWidth: 0,
            }}
          >
            {!compact && <HistoryThumb src={thumbnailUrl(it)} platform={it.platform} />}
            {compact ? (
              <>
                <Count n={it.totalComments} />
                <span style={titleStyle(1)}>{historyLabel(it)}</span>
              </>
            ) : (
              <span
                style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}
              >
                <span style={titleStyle(2)}>{historyLabel(it)}</span>
                <span
                  style={{
                    fontSize: 13,
                    color: "var(--muted)",
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  {fresh?.has(it.id) && (
                    <span
                      style={{
                        padding: "0 8px",
                        borderRadius: 999,
                        background: "var(--surface-2)",
                        color: "var(--muted)",
                        fontWeight: 700,
                      }}
                    >
                      新着
                    </span>
                  )}
                  {it.totalComments !== null && (
                    <span>
                      コメント{" "}
                      <strong style={{ color: "var(--accent-dark)" }}>
                        {it.totalComments.toLocaleString("ja-JP")}
                      </strong>{" "}
                      件
                    </span>
                  )}
                  <time dateTime={it.analyzedAt.toISOString()}>{formatDate(it.analyzedAt)}</time>
                </span>
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function titleStyle(lines: number) {
  return {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    display: "-webkit-box",
    WebkitLineClamp: lines,
    WebkitBoxOrient: "vertical",
    overflowWrap: "anywhere",
  } as const;
}

function Count({ n }: { n: number | null }) {
  return (
    <strong
      style={{
        flex: "0 0 auto",
        minWidth: "6.5em",
        textAlign: "right",
        color: n === null ? "var(--muted)" : "var(--accent-dark)",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {n === null ? "—" : `${n.toLocaleString("ja-JP")} 件`}
    </strong>
  );
}

/** 分析した日時（日本時間） */
export function formatDate(d: Date): string {
  return d.toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
