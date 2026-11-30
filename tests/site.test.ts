import { afterEach, expect, test, vi } from "vitest";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { siteOrigin } from "../src/lib/site";

// 検索・SNS 向けの整え（#79）
afterEach(() => vi.unstubAllEnvs());

test("サイトの URL は APP_ORIGIN の始まりだけ。無い・読めないときは手元", () => {
  expect(siteOrigin("https://cometrix.example/path/")).toBe("https://cometrix.example");
  expect(siteOrigin(undefined)).toBe("http://localhost:3000");
  expect(siteOrigin("not a url")).toBe("http://localhost:3000");
});

test("サイトの地図は、だれでも開けるページだけを絶対 URL で出す", () => {
  vi.stubEnv("APP_ORIGIN", "https://cometrix.example");
  const urls = sitemap().map((e) => e.url);
  expect(urls).toEqual([
    "https://cometrix.example",
    "https://cometrix.example/help",
    "https://cometrix.example/contact",
    "https://cometrix.example/terms",
    "https://cometrix.example/privacy",
    "https://cometrix.example/legal",
  ]);
  expect(urls.some((u) => /\/(s|analysis|me|api)\b/.test(u))).toBe(false);
});

test("API・マイページ・共有リンクは検索に読ませず、地図の場所を伝える", () => {
  vi.stubEnv("APP_ORIGIN", "https://cometrix.example");
  const r = robots();
  const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
  expect(rule.disallow).toEqual(expect.arrayContaining(["/api/", "/me", "/s/"]));
  expect(r.sitemap).toBe("https://cometrix.example/sitemap.xml");
});
