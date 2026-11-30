import type { Metadata } from "next";
import { LegalPage, operatorInfo } from "../../components/LegalPage";
import { pageOpenGraph } from "../../lib/site";

export const metadata: Metadata = {
  title: "特定商取引法に基づく表示 | Cometrix",
  openGraph: pageOpenGraph("特定商取引法に基づく表示 | Cometrix", "/legal"),
};
export const dynamic = "force-dynamic";

const LATER = "公開前に記載します";
const ON_REQUEST = "請求があったときは、遅滞なく開示します";

/**
 * 特定商取引法に基づく表示（#11）。有料版（#9）を始めるまでは販売がないため、
 * 運営者と連絡先だけを出す。運営者の名前・連絡先は環境変数から読む。
 */
export default function LegalNoticePage() {
  const op = operatorInfo();
  const rows: [string, string][] = [
    ["運営者", op.name ?? LATER],
    ["所在地", ON_REQUEST],
    ["電話番号", ON_REQUEST],
    ["メールアドレス", op.email ?? LATER],
  ];
  return (
    <LegalPage
      title="特定商取引法に基づく表示"
      updated="2026年11月29日"
      lead={
        <>
          <p>
            いま本サービスは無料で、有料のプランは販売していません。有料版を始めるときに、販売価格・支払方法・提供時期・返品の扱いなどを記載します。
          </p>
          <dl className="legal-table" style={{ marginTop: 16 }}>
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </>
      }
      sections={[]}
    />
  );
}
