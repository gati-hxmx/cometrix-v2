"use client";

import { useEffect, useRef, useState } from "react";

const button = {
  minHeight: 44,
  minWidth: 44,
  padding: "0 18px",
  border: "1px solid var(--line)",
  borderRadius: "var(--radius)",
  background: "var(--surface)",
  color: "var(--text)",
  font: "inherit",
  cursor: "pointer",
} as const;

/**
 * 退会（#10）。取り返せない操作なので、押したボタンの所で1回だけ聞く（部品 4-2）。
 * 消えるもの・残るもの・元に戻せないことを書き、［戻る］［退会する］。チェックの箱やブラウザの確認は使わない。
 */
export function DeleteAccount({ failed = false }: { failed?: boolean }) {
  const [asking, setAsking] = useState(false);
  const opened = useRef(false);
  const back = useRef<HTMLButtonElement>(null);
  const open = useRef<HTMLButtonElement>(null);
  // 開いたら［戻る］へ、閉じたら［退会する］へフォーカスを移す（部品 4-7）
  useEffect(() => {
    if (asking) back.current?.focus();
    else if (opened.current) open.current?.focus();
    opened.current = opened.current || asking;
  }, [asking]);
  if (!asking)
    return (
      <div>
        {failed && (
          <p role="alert" style={{ margin: "0 0 8px", color: "var(--danger)" }}>
            ⚠ 退会できませんでした。しばらくしてからもう一度押してください。
          </p>
        )}
        <button ref={open} type="button" onClick={() => setAsking(true)} style={button}>
          退会する
        </button>
      </div>
    );
  return (
    <fieldset
      aria-label="退会の確認"
      style={{
        margin: 0,
        minWidth: 0,
        border: "1px solid var(--danger-line)",
        background: "var(--danger-weak)",
        borderRadius: "var(--radius)",
        padding: 16,
      }}
    >
      <p style={{ margin: 0, fontWeight: 700 }}>退会しますか？ 元に戻せません。</p>
      <p style={{ margin: "8px 0 0" }}>
        消えるもの：アカウント・分析の履歴・メモ・切り抜きの範囲・保存した絞り込み・登録したチャンネル
      </p>
      <p style={{ margin: "4px 0 0", color: "var(--muted)" }}>
        残るもの：分析の結果そのもの（同じ配信を分析したほかの人も見るため。あなたの名前は付いていません）
      </p>
      <form
        method="post"
        action="/api/me/delete"
        style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}
      >
        <button ref={back} type="button" onClick={() => setAsking(false)} style={button}>
          戻る
        </button>
        <button
          type="submit"
          style={{
            ...button,
            // 赤の塗りは強すぎるので、白い地に赤い字と赤い枠（配色 1）
            border: "1px solid var(--danger-line)",
            color: "var(--danger)",
            fontWeight: 700,
          }}
        >
          退会する
        </button>
      </form>
    </fieldset>
  );
}
