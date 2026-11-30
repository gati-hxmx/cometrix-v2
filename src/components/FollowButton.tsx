"use client";

import { useState } from "react";
import { track } from "../lib/track";

/**
 * チャンネルの［登録］（#73）。押すたびに登録・解除が切り替わる（もう一度押せば戻る）。
 * ログインしていないときは、ログインしてからこの画面に戻るリンク。
 */
export function FollowButton({
  channelId,
  initial,
  loginHref,
}: {
  channelId: string;
  initial: boolean;
  /** ログインしていなければログインの URL */
  loginHref: string | null;
}) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const style = {
    minHeight: 44,
    minWidth: 44,
    padding: "0 16px",
    border: `1px solid ${on ? "var(--accent-line)" : "var(--line)"}`,
    borderRadius: "var(--radius)",
    background: on ? "var(--accent-weak)" : "var(--surface)",
    color: on ? "var(--accent-dark)" : "var(--text)",
    font: "inherit",
    fontSize: 14,
    fontWeight: 700,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    textDecoration: "none",
    whiteSpace: "nowrap",
  } as const;
  if (loginHref)
    return (
      <a href={loginHref} style={style}>
        登録
      </a>
    );
  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/me/follows", {
        method: on ? "DELETE" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channelId }),
      });
      const body = (await r.json().catch(() => null)) as {
        following?: boolean;
        error?: { message?: string };
      } | null;
      if (r.ok && typeof body?.following === "boolean") {
        if (body.following) track("follow");
        setOn(body.following);
      } else if (r.status === 401)
        setError("ログインが切れました。ログインし直してから押してください。");
      else
        setError(
          body?.error?.message ?? "登録できませんでした。しばらくしてからもう一度押してください。",
        );
    } catch {
      setError("登録できませんでした。しばらくしてからもう一度押してください。");
    } finally {
      setBusy(false);
    }
  };
  // 見出しの枠の flex に直接並べる（ボタンは見出しの右、説明と誤りは次の行に横いっぱいで右寄せ）
  const note = { flexBasis: "100%", textAlign: "right", fontSize: 13 } as const;
  return (
    <>
      <button type="button" aria-pressed={on} disabled={busy} onClick={toggle} style={style}>
        {on ? "登録中" : "登録"}
      </button>
      {on && !error && (
        <span style={{ ...note, color: "var(--muted)" }}>新しいアーカイブを自動で分析します</span>
      )}
      {error && (
        <span role="alert" style={{ ...note, color: "var(--danger)" }}>
          {error}
        </span>
      )}
    </>
  );
}
