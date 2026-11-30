import type { MetadataRoute } from "next";
import { PUBLIC_PATHS, siteOrigin } from "../lib/site";

export const dynamic = "force-dynamic";

/** サイトの地図（#79）。だれでも開けるページだけ。分析・共有・マイページは入れない */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin();
  return PUBLIC_PATHS.map((p) => ({
    url: `${origin}${p === "/" ? "" : p}`,
    changeFrequency: p === "/" ? "weekly" : "monthly",
    priority: p === "/" ? 1 : 0.5,
  }));
}
