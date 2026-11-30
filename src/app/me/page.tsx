import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../../auth/current";
import { DeleteAccount } from "../../components/DeleteAccount";
import { Header } from "../../components/Header";
import { HistoryList } from "../../components/HistoryList";
import { MoreRow } from "../../components/MoreRow";
import { getDb } from "../../db/client";
import { followMax } from "../../lib/channel-follow";
import {
  type FollowItem,
  listFollows,
  listNotices,
  markNoticesRead,
} from "../../lib/channel-follow-db";
import { channelPath } from "../../lib/channel-rank";
import {
  countHistory,
  HISTORY_MAX,
  HISTORY_PAGE,
  type HistoryItem,
  listHistory,
} from "../../lib/history";

export const metadata: Metadata = { title: "マイページ | Cometrix" };

const row = {
  display: "flex",
  gap: 16,
  padding: "12px 0",
  borderTop: "1px solid var(--line)",
  minWidth: 0,
} as const;
const label = { flex: "0 0 7em", color: "var(--muted)" } as const;
const value = { flex: 1, minWidth: 0, overflowWrap: "anywhere" } as const;

const card = {
  background: "var(--surface)",
  border: "1px solid var(--line)",
  borderRadius: "var(--radius)",
  padding: 24,
} as const;

/** マイページ（#7・#8）。ログインが必要。アカウントと、自分が分析した配信の履歴 */
export default async function MyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login?next=%2Fme");
  const sp = await searchParams;
  const all = sp.all === "1";
  let items: HistoryItem[] = [];
  let total = 0;
  let failed = false;
  let follows: FollowItem[] = [];
  let fresh = new Set<string>();
  try {
    const db = getDb();
    const [h, n, f, notes] = await Promise.all([
      listHistory(db, user.id, all ? HISTORY_MAX : HISTORY_PAGE),
      countHistory(db, user.id),
      listFollows(db, user.id),
      listNotices(db, user.id, 50),
    ]);
    [items, total, follows] = [h, n, f];
    // 履歴に出ている分だけ「新着」の札を出し、それだけを「見た」にする（ヘッダーの数が減る）。失敗しても画面は出す
    const shown = new Set(h.map((x) => x.id));
    fresh = new Set(notes.filter((x) => x.unread && shown.has(x.id)).map((x) => x.id));
    if (fresh.size > 0) await markNoticesRead(db, user.id, [...fresh]).catch(() => {});
  } catch {
    failed = true;
  }
  const rest = total - items.length;
  return (
    <>
      <Header />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "32px 16px" }}>
        <section style={card}>
          <h1 style={{ fontSize: 22, margin: "0 0 12px" }}>マイページ</h1>
          <dl style={{ margin: 0 }}>
            <div style={row}>
              <dt style={label}>名前</dt>
              <dd style={{ ...value, margin: 0 }}>{user.name || "（なし）"}</dd>
            </div>
            <div style={row}>
              <dt style={label}>メール</dt>
              <dd style={{ ...value, margin: 0 }}>{user.email}</dd>
            </div>
            <div style={row}>
              <dt style={label}>登録日</dt>
              <dd style={{ ...value, margin: 0 }}>
                {user.createdAt.toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })}
              </dd>
            </div>
          </dl>
          <form method="post" action="/api/auth/logout" style={{ marginTop: 20 }}>
            <button
              type="submit"
              style={{
                minHeight: 44,
                minWidth: 44,
                padding: "0 18px",
                border: "1px solid var(--line)",
                borderRadius: "var(--radius)",
                background: "var(--surface)",
                color: "var(--text)",
                font: "inherit",
                cursor: "pointer",
              }}
            >
              ログアウト
            </button>
          </form>
        </section>
        <section style={{ ...card, marginTop: 16 }}>
          <h2 style={{ fontSize: 16, margin: "0 0 8px" }}>
            登録したチャンネル
            <span style={{ fontSize: 14, fontWeight: 400, color: "var(--muted)", marginLeft: 8 }}>
              {follows.length} / {followMax()}
            </span>
          </h2>
          {follows.length === 0 ? (
            <p style={{ margin: 0, color: "var(--muted)" }}>
              まだありません。分析画面の ⋮
              からチャンネルのランキングを開き、［登録］すると、新しいアーカイブを自動で分析して履歴に入れます。
            </p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {follows.map((f, i) => (
                <li
                  key={f.channelId}
                  style={{ borderTop: i === 0 ? "none" : "1px solid var(--line)" }}
                >
                  <Link
                    href={channelPath(f.channelId) ?? "/me"}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      minHeight: 44,
                      color: "var(--text)",
                      textDecoration: "none",
                    }}
                  >
                    <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      {f.name ??
                        (f.channelId.startsWith("twitch:")
                          ? "Twitch のチャンネル"
                          : "YouTube のチャンネル")}
                    </span>
                    <span aria-hidden style={{ color: "var(--muted)" }}>
                      ›
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section id="history" style={{ ...card, marginTop: 16, scrollMarginTop: 16 }}>
          <h2 style={{ fontSize: 16, margin: "0 0 8px" }}>
            分析の履歴
            {total > 0 && (
              <span style={{ fontSize: 14, fontWeight: 400, color: "var(--muted)", marginLeft: 8 }}>
                {total.toLocaleString("ja-JP")} 件
              </span>
            )}
          </h2>
          {failed ? (
            <p role="alert" style={{ margin: 0, color: "var(--danger)" }}>
              ⚠ 履歴を読めませんでした。しばらくしてから開き直してください。
            </p>
          ) : items.length === 0 ? (
            <p style={{ margin: 0, color: "var(--muted)" }}>
              まだありません。ログインしたまま配信を分析すると、ここに残ります。
            </p>
          ) : (
            <>
              <HistoryList items={items} fresh={fresh} />
              {rest > 0 && !all && (
                <MoreRow
                  href="/me?all=1#history"
                  label={`ほか ${rest.toLocaleString("ja-JP")} 件`}
                />
              )}
              {rest > 0 && all && (
                <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--muted)" }}>
                  新しい {HISTORY_MAX.toLocaleString("ja-JP")} 件を出しています。
                </p>
              )}
            </>
          )}
        </section>
        {/* 退会（#10）。めったに使わないので一番下に */}
        <section style={{ ...card, marginTop: 16 }}>
          <h2 style={{ fontSize: 16, margin: "0 0 8px" }}>退会</h2>
          <DeleteAccount failed={sp.delete === "failed"} />
        </section>
      </main>
    </>
  );
}
