import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "../../components/LegalPage";
import { pageOpenGraph } from "../../lib/site";

const TITLE = "使い方・よくある質問 | Cometrix";
const DESCRIPTION =
  "Cometrix の使い方と、よくある質問。YouTube・Twitch の配信アーカイブの URL を入れると、チャットの盛り上がりをグラフで見られます。";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: pageOpenGraph(TITLE, "/help", DESCRIPTION),
};

/** 使い方・よくある質問（#79）。読み物の画面（LegalPage）と同じ形 */
export default function HelpPage() {
  return (
    <LegalPage
      title="使い方・よくある質問"
      updated="2026年11月30日"
      lead={
        <p style={{ margin: 0 }}>
          配信のアーカイブの URL
          を入れると、チャットのコメントを数えて、盛り上がった場面をグラフで見られます。ログインしなくても使えます。
        </p>
      }
      sections={[
        {
          title: "使い方",
          body: (
            <ol>
              <li>
                YouTube のライブのアーカイブか、Twitch の過去の配信の URL をコピーし、
                <Link className="text-link" href="/">
                  トップ
                </Link>
                の入力欄に貼って［分析］を押します。
              </li>
              <li>
                チャットを読み終わると、コメント数のグラフが出ます。山を押すと、その場面から再生します。
              </li>
              <li>
                笑い・拍手などの反応、時刻の目次、チャットの一覧で、どこが盛り上がったかを確かめます。分析のタイトルの右の
                ⋮（書き出しと共有）から、グラフの画像・チャプター文・共有リンクを作れます。
              </li>
            </ol>
          ),
        },
        {
          title: "どの配信を分析できますか？",
          body: (
            <p>
              チャットのリプレイが残っている YouTube のライブのアーカイブと、Twitch
              の過去の配信です。非公開・削除された動画、メンバー限定の配信、チャットのない動画は分析できません。
            </p>
          ),
        },
        {
          title: "分析にどれくらいかかりますか？",
          body: (
            <p>
              配信の長さとコメントの数によります。分析中の画面に、読み終わった割合が出ます。混んでいるときは「少し待ってから」と出るので、時間をおいてからお試しください。
            </p>
          ),
        },
        {
          title: "笑いはどう数えていますか？",
          body: (
            <p>
              「草」「笑」、「w」が2つ以上続くもの・最後の1つの「w」（「それなw」）、「lol」「haha」、笑いの絵文字などを含むコメントを、笑いとして数えます。拍手（「888」など）やほかの反応も、種類ごとに色を分けて数えます。
            </p>
          ),
        },
        {
          title: "お金はかかりますか？",
          body: <p>いまは無料で使えます。</p>,
        },
        {
          title: "ログインすると何ができますか？",
          body: (
            <p>
              分析の履歴が残ります。メモ・切り抜きの範囲・保存した絞り込みは、別の端末でも同じものが見られます。チャンネルを登録すると、新しい配信を自動で分析し、マイページでお知らせします。
            </p>
          ),
        },
        {
          title: "自分のコメントや配信の分析を消してほしいときは？",
          body: (
            <p>
              <Link className="text-link" href="/contact">
                お問い合わせ
              </Link>
              にある連絡先のメールでお知らせください。確かめたうえで消します。
            </p>
          ),
        },
      ]}
    />
  );
}
