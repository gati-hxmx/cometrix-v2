import type { ReactNode } from "react";
import { Header } from "./Header";

export type LegalSection = { title: string; body: ReactNode };

/** 利用規約・プライバシーポリシー・特商法の表示の共通の形（#11）。読みやすい幅の1段で、見出しと本文だけ */
export function LegalPage({
  title,
  updated,
  lead,
  sections,
}: {
  title: string;
  updated: string;
  lead?: ReactNode;
  sections: LegalSection[];
}) {
  return (
    <>
      <Header />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "32px 16px" }}>
        <article
          className="legal"
          style={{
            background: "var(--surface)",
            border: "1px solid var(--line)",
            borderRadius: "var(--radius)",
            padding: 24,
          }}
        >
          <h1 style={{ fontSize: 22, margin: "0 0 4px" }}>{title}</h1>
          <p style={{ margin: "0 0 16px", color: "var(--muted)", fontSize: 14 }}>
            最終更新：{updated}
          </p>
          {lead && <div style={{ margin: "0 0 8px" }}>{lead}</div>}
          {sections.map((s) => (
            <section key={s.title} style={{ marginTop: 24 }}>
              <h2 style={{ fontSize: 17, margin: "0 0 8px" }}>{s.title}</h2>
              {s.body}
            </section>
          ))}
        </article>
      </main>
    </>
  );
}

/** 運営者の名前・連絡先。公開リポジトリに個人の情報を書かないよう、環境変数から読む */
export function operatorInfo() {
  return {
    name: process.env.OPERATOR_NAME?.trim() || null,
    email: process.env.CONTACT_EMAIL?.trim() || null,
  };
}
