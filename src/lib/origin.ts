// サーバーで、外から見た URL の始まり（https://example.com）を決める（#68 の SNS の絵の URL）。
// APP_ORIGIN があればそれを使う。無ければリクエストの Host と X-Forwarded-Proto（nginx の後ろ）から作る。

const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/i;

export function requestOrigin(
  h: Headers,
  env: string | undefined = process.env.APP_ORIGIN,
): string {
  if (env) {
    try {
      return new URL(env).origin;
    } catch {
      // 読めない値は使わず、下でリクエストから作る
    }
  }
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  const proto = (h.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  if (!HOST.test(host)) return "http://localhost:3000";
  const local = /^(localhost|127\.|\[?::1)/.test(host);
  return `${proto === "http" || proto === "https" ? proto : local ? "http" : "https"}://${host}`;
}

/**
 * 書き換えの API が、このサイトの画面から送られたかを確かめる（よそのサイトからの送信を断る）。
 * ブラウザは POST・DELETE の fetch とフォーム送信に Origin を付けるので、無いか違えば断る。
 */
export function isSameOrigin(req: Request): boolean {
  // ブラウザが付ける Sec-Fetch-Site はページ側から書き換えられない。LAN の IP で開いたときなど、
  // 外から見た URL を決めきれない場合もこれで通す
  if (req.headers.get("sec-fetch-site") === "same-origin") return true;
  return req.headers.get("origin") === requestOrigin(req.headers);
}
