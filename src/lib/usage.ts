// 個人を追わないアクセス解析（#81）。主な操作を日ごとの回数だけ数える。
// Cookie・IP アドレス・利用者の ID は使わず、保存もしない。

export const USAGE_EVENTS = [
  { key: "analyze_start", name: "分析を始めた" },
  { key: "compare_add", name: "比べる配信を足した" },
  { key: "clip_add", name: "切り抜きの範囲を足した" },
  { key: "export_png", name: "グラフの画像を保存した" },
  { key: "export_chapters", name: "チャプター文をコピーした" },
  { key: "export_xml", name: "編集ソフト用に書き出した" },
  { key: "share_create", name: "共有リンクを作った" },
  { key: "follow", name: "チャンネルを登録した" },
  { key: "reanalyze", name: "分析し直した" },
  { key: "feedback_sent", name: "問い合わせを送った" },
] as const;

export type UsageEvent = (typeof USAGE_EVENTS)[number]["key"];

export function isUsageEvent(v: unknown): v is UsageEvent {
  return USAGE_EVENTS.some((e) => e.key === v);
}

/** 日本時間の日付（2026-11-30）。日ごとの数え分けに使う */
export function tokyoDay(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(now);
}
