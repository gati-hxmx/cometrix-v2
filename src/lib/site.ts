// 検索・SNS 向けの整え（#79）。外から見た URL の始まりと、サイトの説明。

export const SITE_NAME = "Cometrix";
export const SITE_TAGLINE = "配信のチャットから盛り上がりを見る";
export const SITE_DESCRIPTION =
  "YouTube・Twitch の配信アーカイブの URL を入れるだけで、チャットのコメント数・笑い・拍手をグラフにし、盛り上がった場面からすぐ再生できます。時刻の目次やチャプター文、グラフの画像も作れます。";

/** サイトの URL の始まり（https://example.com）。APP_ORIGIN が無い・読めないときは手元の URL */
export function siteOrigin(env: string | undefined = process.env.APP_ORIGIN): string {
  try {
    if (env) return new URL(env).origin;
  } catch {
    // 下の手元の URL にする
  }
  return "http://localhost:3000";
}

/** 検索に出す、だれでも開けるページ */
export const PUBLIC_PATHS = ["/", "/help", "/contact", "/terms", "/privacy", "/legal"] as const;
