import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "../../components/Header";

export const metadata: Metadata = { title: "退会しました | Cometrix" };

/** 退会が終わった画面（#10） */
export default function GoodbyePage() {
  return (
    <>
      <Header />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "32px 16px" }}>
        <section
          style={{
            background: "var(--surface)",
            border: "1px solid var(--line)",
            borderRadius: "var(--radius)",
            padding: 24,
          }}
        >
          <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>退会しました</h1>
          <p style={{ margin: 0 }}>
            アカウントと、分析の履歴・メモなどを消しました。ご利用ありがとうございました。
          </p>
          <p style={{ margin: "4px 0 0", color: "var(--muted)" }}>
            ログインしなくても、配信の分析はこれまでどおり使えます。
          </p>
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 44,
              marginTop: 16,
              padding: "0 18px",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius)",
              color: "var(--text)",
              textDecoration: "none",
            }}
          >
            トップへ
          </Link>
        </section>
      </main>
    </>
  );
}
