import Link from "next/link";
import { Suspense } from "react";
import { currentUser } from "../auth/current";
import { isLoginConfigured } from "../auth/google";
import { getDb } from "../db/client";
import { unreadCount } from "../lib/channel-follow-db";
import { LoginLink } from "./LoginLink";
import { ThemeToggle } from "./ThemeToggle";

const headerButton = {
  minHeight: 44,
  minWidth: 44,
  padding: "0 14px",
  border: "1px solid var(--line)",
  borderRadius: "var(--radius)",
  background: "var(--surface)",
  color: "var(--text)",
  fontSize: 14,
  display: "flex",
  alignItems: "center",
  textDecoration: "none",
  whiteSpace: "nowrap",
} as const;

/**
 * 画面の一番上。左にロゴ（トップへの入口）、右に［ログイン］か［マイページ］（#7）と明るい／暗いの切り替え。
 * ログインの設定（GOOGLE_CLIENT_ID など）がないときは［ログイン］を出さない。
 */
export async function Header() {
  const user = await currentUser();
  const showLogin = !user && isLoginConfigured();
  // 自動で分析が終わってまだ見ていない配信の数（#73）。読めなくても画面は出す
  let unread = 0;
  if (user) {
    try {
      unread = await unreadCount(getDb(), user.id);
    } catch {}
  }
  return (
    <header style={{ background: "var(--surface)", borderBottom: "1px solid var(--line)" }}>
      <div
        style={{
          maxWidth: 1100,
          margin: "0 auto",
          padding: "0 16px",
          minHeight: 52,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <Link
          href="/"
          aria-label="Cometrix トップへ"
          style={{
            color: "var(--accent-dark)",
            fontWeight: 700,
            fontSize: 18,
            textDecoration: "none",
            minHeight: 44,
            display: "flex",
            alignItems: "center",
          }}
        >
          Cometrix
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {user ? (
            <Link
              href={unread > 0 ? "/me#history" : "/me"}
              style={{ ...headerButton, gap: 6 }}
              aria-label={
                unread > 0 ? `マイページ（自動で分析した新しい配信 ${unread} 件）` : undefined
              }
            >
              マイページ
              {unread > 0 && (
                // 数の入った灰色の丸札（配色 2-1）
                <span
                  aria-hidden
                  style={{
                    minWidth: 20,
                    height: 20,
                    padding: "0 6px",
                    boxSizing: "border-box",
                    borderRadius: 999,
                    background: "var(--surface-2)",
                    color: "var(--muted)",
                    fontSize: 12,
                    fontWeight: 700,
                    display: "inline-grid",
                    placeItems: "center",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
          ) : (
            showLogin && (
              <Suspense
                fallback={
                  <Link href="/login" style={headerButton}>
                    ログイン
                  </Link>
                }
              >
                <LoginLink style={headerButton} />
              </Suspense>
            )
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
