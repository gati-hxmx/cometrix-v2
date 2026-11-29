"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

/**
 * メモ・切り抜きの範囲・保存した絞り込みの置き場（#71）。
 * ログインしていればアカウント（/api/me/data）、していなければ今までどおりこのブラウザ（localStorage）。
 * ログインしているのにブラウザに残っている分は、開いたときにアカウントへ引き継ぎ、ブラウザからは消す。
 * 開くときにアカウントに届かない（通信の失敗・ログインの期限切れ）なら、その回はブラウザに保存し、次に引き継ぐ。
 */

const SignedIn = createContext(false);

export function UserStoreProvider({
  signedIn,
  children,
}: {
  signedIn: boolean;
  children: ReactNode;
}) {
  return <SignedIn.Provider value={signedIn}>{children}</SignedIn.Provider>;
}

export type StoreWhere = "account" | "browser";

/** 名前ごとの書き込みの列。前の書き込みが終わってから次を送り、古い中身が後から上書きしないようにする */
const queues = new Map<string, Promise<unknown>>();

/** 書き込みを名前ごとの列に並べて送る（前が終わってから次）。失敗しても列は止めない */
export function queuedPut<T>(
  key: string,
  value: string | null,
  send: (k: string, v: string | null) => Promise<T>,
): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).then(() => send(key, value));
  queues.set(
    key,
    run.catch(() => {}),
  );
  return run;
}

/** 部品のあいだで最新の中身を分け合う（書き出しが切り抜きの範囲を読むときなど） */
const latest = new Map<string, string | null>();

/** 今の中身をすぐ読む。読み込み前ならブラウザの分 */
export function peekStored(key: string): string | null {
  if (latest.has(key)) return latest.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string | null): boolean {
  try {
    if (value === null || value === "") localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

async function put(key: string, value: string | null, merge = false): Promise<string | null> {
  const res = await fetch("/api/me/data", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key, value, merge }),
  });
  if (!res.ok) throw new Error(String(res.status));
  return ((await res.json()) as { value: string | null }).value;
}

async function get(key: string): Promise<string | null> {
  const res = await fetch(`/api/me/data?key=${encodeURIComponent(key)}`, { cache: "no-store" });
  if (!res.ok) throw new Error(String(res.status));
  return ((await res.json()) as { value: string | null }).value;
}

export type StoreIo = {
  readLocal: (key: string) => string | null;
  writeLocal: (key: string, value: string | null) => boolean;
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string | null, merge?: boolean) => Promise<string | null>;
};

/**
 * 開いたときに読む。ログインしていれば、ブラウザに残った分をアカウントへ引き継いでからブラウザの分を消す。
 * アカウントに届かなければ、ブラウザの分を使い、その回はブラウザに保存する。
 */
export async function loadValue(
  key: string,
  signedIn: boolean,
  io: StoreIo,
): Promise<{ value: string | null; where: StoreWhere }> {
  const local = io.readLocal(key);
  if (!signedIn) return { value: local, where: "browser" };
  try {
    if (local === null) return { value: await io.get(key), where: "account" };
    const merged = await io.put(key, local, true);
    io.writeLocal(key, null);
    return { value: merged, where: "account" };
  } catch {
    return { value: local, where: "browser" };
  }
}

/**
 * 1つの中身を読み書きする。loaded になるまでは value を使わない（読み込み前の空で上書きしない）。
 * save は保存できたら true。
 */
export function useStored(key: string) {
  const signedIn = useContext(SignedIn);
  const [value, setValue] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const where = useRef<StoreWhere>("browser");

  useEffect(() => {
    let live = true;
    setLoaded(false);
    (async () => {
      const { value: v, where: w } = await loadValue(key, signedIn, {
        readLocal,
        writeLocal,
        get,
        put,
      });
      if (!live) return;
      where.current = w;
      latest.set(key, v);
      setValue(v);
      setLoaded(true);
    })();
    return () => {
      live = false;
    };
  }, [key, signedIn]);

  const save = useCallback(
    async (next: string | null): Promise<boolean> => {
      latest.set(key, next);
      if (where.current === "browser") return writeLocal(key, next);
      try {
        await queuedPut(key, next, put);
        return true;
      } catch {
        // 届かなければ false（呼んだ部品がお知らせを出し、次の変更でもう一度保存する）。
        // ブラウザに残すと、次に開いたとき古い分と新しい分が両方メモに入ってしまうので残さない
        return false;
      }
    },
    [key],
  );

  return { value, loaded, save };
}
