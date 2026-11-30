import { currentUser } from "../auth/current";
import { Header } from "../components/Header";
import { HistoryList } from "../components/HistoryList";
import { MoreRow } from "../components/MoreRow";
import { UrlForm } from "../components/UrlForm";
import { getDb } from "../db/client";
import { countHistory, type HistoryItem, listHistory, RECENT_LIMIT } from "../lib/history";
import { sharedUrl } from "../lib/share";

// トップ。形は docs/screens/top.md（案 B）。ログインしていれば「最近の分析」（#8）。
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // ほかのアプリの「共有」から来たとき（#70）は、受け取った URL を入力欄に入れておく
  const shared = sharedUrl(await searchParams);
  const recent = await loadRecent();
  return (
    <>
      <Header />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "48px 16px" }}>
        <h1 style={{ fontSize: 24, margin: "0 0 16px" }}>URL を入れて分析</h1>
        {/* key：ヘッダーのリンクで / に戻ったとき、前に受け取った URL を残さない */}
        <UrlForm key={shared ?? ""} autoFocus initial={shared ?? undefined} />
        {recent && recent.items.length > 0 && (
          <section
            aria-labelledby="recent"
            style={{
              marginTop: 24,
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius)",
              padding: "12px 16px",
            }}
          >
            <h2 id="recent" style={{ fontSize: 16, margin: "4px 0 4px" }}>
              最近の分析
            </h2>
            <HistoryList items={recent.items} compact />
            {recent.total > recent.items.length && (
              <MoreRow
                href="/me#history"
                label={`ほか ${(recent.total - recent.items.length).toLocaleString("ja-JP")} 件`}
              />
            )}
          </section>
        )}
      </main>
    </>
  );
}

/** ログインしている人の最近の分析。ログインしていない・DB に届かないときは出さない */
async function loadRecent(): Promise<{ items: HistoryItem[]; total: number } | null> {
  const user = await currentUser();
  if (!user) return null;
  try {
    const db = getDb();
    const [items, total] = await Promise.all([
      listHistory(db, user.id, RECENT_LIMIT),
      countHistory(db, user.id),
    ]);
    return { items, total };
  } catch {
    return null;
  }
}
