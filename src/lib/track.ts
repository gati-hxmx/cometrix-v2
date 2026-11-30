import type { UsageEvent } from "./usage";

/** 主な操作を数えるために知らせる（#81）。失敗しても何もしない。ページを離れても届くよう keepalive */
export function track(name: UsageEvent) {
  try {
    void fetch("/api/usage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // fetch が無い環境（テスト）では数えない
  }
}
