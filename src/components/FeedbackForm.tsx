"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FEEDBACK_KINDS, FEEDBACK_MAX, FEEDBACK_MIN, type FeedbackKind } from "../lib/feedback";
import { chipStyle } from "./chip";
import { Toast } from "./Toast";

/** 問い合わせ・不具合報告のフォーム（#81）。種類はチップで選び、内容だけを書く */
export function FeedbackForm() {
  // いちばん多い「うまく動かない」を最初から選んでおく（部品 2-2）
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [message, setMessage] = useState("");
  const [page, setPage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // どの画面から来たか（このサイトの中から来たときだけ、道筋を添える）
  useEffect(() => {
    try {
      const ref = new URL(document.referrer);
      if (ref.origin === location.origin && ref.pathname !== "/contact") setPage(ref.pathname);
    } catch {
      // 直接開いたときは添えない
    }
  }, []);

  const length = message.trim().length;
  const canSubmit = !busy && length >= FEEDBACK_MIN && length <= FEEDBACK_MAX;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit) return;
    const website = new FormData(e.currentTarget).get("website");
    setBusy(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, message, page, website }),
      });
      if (res.ok) {
        setDone(true);
        return;
      }
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      setToast(body?.error ?? "送れませんでした。もう一度お試しください。");
    } catch {
      setToast("通信できませんでした。もう一度お試しください。");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div role="status">
        <p style={{ margin: 0, fontWeight: 700 }}>届きました。ありがとうございます。</p>
        <p style={{ margin: "4px 0 0", color: "var(--muted)" }}>
          いただいた内容は、直す・作る順番を決めるのに使います。
        </p>
        <Link href="/" style={plainButton}>
          トップへ
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      <fieldset style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}>
        <legend style={{ fontWeight: 700, marginBottom: 8, padding: 0 }}>種類</legend>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {FEEDBACK_KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              aria-pressed={kind === k.key}
              onClick={() => setKind(k.key)}
              style={chipStyle(kind === k.key)}
            >
              {k.name}
            </button>
          ))}
        </div>
      </fieldset>

      <label
        htmlFor="feedback-message"
        style={{ display: "block", fontWeight: 700, margin: "20px 0 8px" }}
      >
        内容
      </label>
      <textarea
        id="feedback-message"
        value={message}
        maxLength={FEEDBACK_MAX}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="例：分析の画面でグラフが出ません（スマホ・Chrome）"
        aria-describedby="feedback-count"
        style={{
          width: "100%",
          boxSizing: "border-box",
          minHeight: 180,
          resize: "vertical",
          padding: 12,
          border: "1px solid var(--line)",
          borderRadius: "var(--radius)",
          background: "var(--surface)",
          color: "var(--text)",
          font: "inherit",
          fontSize: 16,
          lineHeight: 1.6,
        }}
      />
      <p
        id="feedback-count"
        style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: 13, textAlign: "right" }}
      >
        {message.length.toLocaleString("ja-JP")} / {FEEDBACK_MAX.toLocaleString("ja-JP")} 文字
      </p>

      {/* 人には見えない欄（機械の送りつけを見分ける）。読み上げにも Tab にも出さない */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }}
      />

      <button
        type="submit"
        disabled={!canSubmit}
        aria-busy={busy}
        style={{
          marginTop: 12,
          minWidth: 44,
          minHeight: 44,
          padding: "0 24px",
          border: 0,
          borderRadius: "var(--radius)",
          background: "var(--accent)",
          color: "var(--on-accent)",
          fontSize: 16,
          opacity: canSubmit || busy ? 1 : 0.5,
          cursor: canSubmit ? "pointer" : "not-allowed",
        }}
      >
        {busy ? "送っています…" : "送る"}
      </button>
      <Toast message={toast} onClose={() => setToast(null)} />
    </form>
  );
}

const plainButton = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 44,
  marginTop: 16,
  padding: "0 18px",
  border: "1px solid var(--line)",
  borderRadius: "var(--radius)",
  color: "var(--text)",
  textDecoration: "none",
} as const;
