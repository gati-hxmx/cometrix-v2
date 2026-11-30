import type { MetadataRoute } from "next";
import { siteOrigin } from "../lib/site";

export const dynamic = "force-dynamic";

/** 検索の機械への案内（#79）。API・マイページ・ログインは読ませない。共有リンクは SNS の絵を出すため読ませ、ページ側で noindex にする */
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/me", "/login", "/goodbye"] },
    sitemap: `${origin}/sitemap.xml`,
  };
}
