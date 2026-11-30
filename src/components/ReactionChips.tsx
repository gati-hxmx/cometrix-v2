"use client";
import {
  REACTION_KEYS,
  type ReactionKey,
  type ReactionKind,
  reactionColor,
  reactionName,
  sharePercent,
} from "../lib/reactions";
import { chipStyle } from "./chip";

/**
 * 反応の種類の札（#62、案 K）。「すべて」と6つの種類を並べ、押した種類をグラフの棒のいちばん下に置いて浮かせる。
 * 札には件数（スマホは省く：.reaction-count）。選んでいるときは下に「神 1,135 件（全体の 11%）」。
 */
export function ReactionChips({
  totals,
  focus,
  onFocus,
}: {
  /** 種類ごとの合計。読み込み中は null */
  totals: Record<ReactionKind, number> | null;
  focus: ReactionKey | null;
  onFocus: (k: ReactionKey | null) => void;
}) {
  const all = totals ? Object.values(totals).reduce((s, n) => s + n, 0) : 0;
  const chip = (on: boolean) => chipStyle(on, focus !== null);
  return (
    <div style={{ marginTop: 8 }}>
      <fieldset
        aria-label="反応の種類（押すとその種類を浮かせる）"
        style={{ margin: 0, padding: 0, border: 0, display: "flex", flexWrap: "wrap", gap: 6 }}
      >
        <button
          type="button"
          aria-pressed={focus === null}
          onClick={() => onFocus(null)}
          style={chip(focus === null)}
        >
          すべて
        </button>
        {REACTION_KEYS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={focus === k}
            onClick={() => onFocus(focus === k ? null : k)}
            style={chip(focus === k)}
          >
            <span
              aria-hidden
              style={{ width: 10, height: 10, borderRadius: 3, background: reactionColor(k) }}
            />
            {reactionName(k)}
            {totals && (
              <span className="reaction-count" style={{ fontWeight: 400, color: "var(--muted)" }}>
                {totals[k].toLocaleString("ja-JP")}
              </span>
            )}
          </button>
        ))}
      </fieldset>
      {/* 読み上げの入れ物は出したままにし、中の文だけ替える（出すと同時に書くと読まれないことがある） */}
      <p
        aria-live="polite"
        style={{
          margin: focus && totals ? "6px 0 0" : 0,
          color: "var(--muted)",
          fontSize: 13,
        }}
      >
        {focus && totals
          ? `${reactionName(focus)} ${totals[focus].toLocaleString("ja-JP")} 件（全体の ${sharePercent(totals[focus], all)}%）`
          : ""}
      </p>
    </div>
  );
}
