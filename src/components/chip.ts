import type { CSSProperties } from "react";

/**
 * 1つ選ぶチップ（選択ボタンの並び、部品 2-7）の見た目。押せる高さは 44px。
 * 選んでいるものは `--accent-weak` の地・`--accent-dark` の文字。dim は「ほかを選んでいるので控えめ」。
 */
export function chipStyle(on: boolean, dim = false): CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    padding: "0 12px",
    borderRadius: 999,
    border: `1px solid ${on ? "var(--accent-line)" : "var(--line)"}`,
    background: on ? "var(--accent-weak)" : "var(--surface)",
    color: on ? "var(--accent-dark)" : dim ? "var(--muted)" : "var(--text)",
    font: "inherit",
    fontSize: 14,
    fontWeight: 700,
    whiteSpace: "nowrap",
    cursor: "pointer",
  };
}
