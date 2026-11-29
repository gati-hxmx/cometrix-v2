import type { Metadata } from "next";
import { LegalPage, operatorInfo } from "../../components/LegalPage";

export const metadata: Metadata = { title: "特定商取引法に基づく表示 | Cometrix" };
export const dynamic = "force-dynamic";

const LATER = "有料版の販売を始めるときに記載します";

/**
 * 特定商取引法に基づく表示（#11）。有料版（#9）を始めるまでは販売がないため、
 * 売るものの欄は「販売を始めるときに記載」とする。運営者の名前・連絡先は環境変数から読む。
 */
export default function LegalNoticePage() {
  const op = operatorInfo();
  const rows: [string, string][] = [
    ["販売業者", op.name ?? LATER],
    ["運営責任者", op.name ?? LATER],
    ["所在地", "請求があったときは、遅滞なく開示します"],
    ["電話番号", "請求があったときは、遅滞なく開示します"],
    ["メールアドレス", op.email ?? LATER],
    ["販売価格", LATER],
    ["商品代金以外の必要料金", "インターネットの接続料・通信料はお客様のご負担です"],
    ["支払方法", LATER],
    ["支払時期", LATER],
    ["サービスの提供時期", LATER],
    ["返品・キャンセル", LATER],
  ];
  return (
    <LegalPage
      title="特定商取引法に基づく表示"
      updated="2026年11月29日"
      lead={
        <p style={{ margin: 0 }}>
          いま本サービスは無料で、有料のプランは販売していません。有料版を始めるときに、価格などを記載します。
        </p>
      }
      sections={[
        {
          title: "表示事項",
          body: (
            <dl className="legal-table">
              {rows.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          ),
        },
      ]}
    />
  );
}
