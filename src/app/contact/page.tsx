import type { Metadata } from "next";
import { FeedbackForm } from "../../components/FeedbackForm";
import { Header } from "../../components/Header";
import { operatorInfo } from "../../components/LegalPage";
import { pageOpenGraph } from "../../lib/site";

export const metadata: Metadata = {
  title: "お問い合わせ | Cometrix",
  openGraph: pageOpenGraph("お問い合わせ | Cometrix", "/contact"),
};
export const dynamic = "force-dynamic";

/** 問い合わせ・不具合報告（#81）。読み物の画面と同じ幅の白い枠1つ */
export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { email } = operatorInfo();
  const { from } = await searchParams;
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
          <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>お問い合わせ</h1>
          <p style={{ margin: "0 0 20px", lineHeight: 1.8 }}>
            うまく動かないところや、ほしい機能を送れます。送った内容は改善の記録として公開の場所に残るので、
            <strong>メールアドレスや本名は書かないでください</strong>（書いても自動で伏せます）。
          </p>
          <FeedbackForm from={typeof from === "string" ? from : null} hasEmail={email !== null} />
          <p style={{ margin: "24px 0 0", color: "var(--muted)", fontSize: 14, lineHeight: 1.8 }}>
            返事がほしいとき・ご自身の情報を消してほしいときは、メールでお送りください：
            {email ? (
              <a className="text-link" href={`mailto:${email}`}>
                {email}
              </a>
            ) : (
              "公開前に記載します"
            )}
          </p>
        </section>
      </main>
    </>
  );
}
