import { CLIP_MAX, parseClips, serializeClips } from "./clip-ranges";
import { MEMO_MAX } from "./memo";
import { MAX_SAVED, parseSaved, SAVED_KEY } from "./saved-filters";

/**
 * アカウントに保存するもの（#71）。名前（key）と中身（value）は、ブラウザ（localStorage）に置いていたものと同じ。
 * - cometrix:memo:<分析の ID>：メモ（#27）
 * - cometrix:clips:<分析の ID>：切り抜きの範囲（#58）
 * - cometrix-saved-filters：保存した絞り込み（#67）
 */

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
// 分析の ID は大文字で URL に入っても開けるので、大文字も通す
const KEY = new RegExp(`^(?:cometrix:(?:memo|clips):${UUID}|${SAVED_KEY})$`, "i");

/** 1つの中身の上限（文字数）。メモの上限 2 万字に、全角や JSON の分の余裕を持たせる */
export const VALUE_MAX = 100_000;

export type DataKind = "memo" | "clips" | "saved";

/** 保存してよい名前か。違えば null */
export function dataKind(key: string): DataKind | null {
  if (!KEY.test(key)) return null;
  if (key.toLowerCase() === SAVED_KEY) return "saved";
  return key.startsWith("cometrix:memo:") ? "memo" : "clips";
}

/**
 * ブラウザに残っていた分（local）を、アカウントの分（account）に引き継ぐ。どちらも消さない。
 * - メモ：同じなら1つ。違えばアカウントの後ろに空行をはさんでブラウザの分を足す（上限で切る）
 * - 範囲：両方を合わせる（ID が同じものはアカウントの方）。上限 50 個
 * - 絞り込み：両方を合わせる（名前が同じものはアカウントの方）。上限 20 個
 */
export function mergeData(kind: DataKind, account: string | null, local: string): string {
  if (account === null || account === "") return local;
  if (kind === "memo") {
    if (account === local || local.trim() === "" || account.includes(local)) return account;
    const joined = `${account}\n\n${local}`.slice(0, MEMO_MAX);
    // 絵文字などの途中で切れたら、その半端な1文字を落とす
    return /[\ud800-\udbff]$/.test(joined) ? joined.slice(0, -1) : joined;
  }
  if (kind === "clips") {
    const a = parseClips(account);
    const ids = new Set(a.map((c) => c.id));
    const merged = [...a, ...parseClips(local).filter((c) => !ids.has(c.id))].slice(0, CLIP_MAX);
    return serializeClips(parseClips(serializeClips(merged)));
  }
  const a = parseSaved(account);
  const names = new Set(a.map((s) => s.name));
  return JSON.stringify(
    [...a, ...parseSaved(local).filter((s) => !names.has(s.name))].slice(0, MAX_SAVED),
  );
}
