# 共通部品

画面で使う部品はここに置き、画面ごとに似た部品を作らない（[部品 5](../../docs/design/components.md#5-共通部品を使い回す)）。
見本帳は #2 で最初の見た目を決めたあとに `/styleguide` として作る。

- `Segmented`：表示の切り替え（つながった札「A｜B」、[基本 4](../../docs/design/layout.md#4-切り替えボタンの位置)）。枠の右端に置く。札に `href` を渡すと URL で切り替えるリンクになる（サーバーで描く画面用、#72）。
- `HistoryThumb`：履歴・ランキングのサムネイル。読めないときは置き場の名前の枠。`className` で大きさ、`time` で右下の時刻。
- `chipStyle`（`chip.ts`）：1つ選ぶチップの見た目（[部品 2-7](../../docs/design/components.md#2-文字を打たせない)）。反応の種類・問い合わせの種類で使う。
- `Icon`：線のアイコン（[アイコン](../../docs/design/icons.md)）。絵は Lucide の形。使える名前は icons.md の一覧にあるものだけ。
- `ExportMenu`：書き出しの ⋮ メニュー（[部品 5-9](../../docs/design/components.md#5-9-小さなメニュー)）。重ねて出す見た目は globals.css の `.menu-host`・`.menu-pop`。ほかの ⋮ もこの形で作る。
- `LegalPage`：利用規約・プライバシーポリシー・特商法の表示の読み物の形（#11）。運営者の名前・連絡先は `operatorInfo()`（環境変数）。
- `SiteFooter`：全部の画面の一番下のリンク（[部品 5-12](../../docs/design/components.md#5-12-画面の一番下のリンク)）。root layout で1回だけ出す。
