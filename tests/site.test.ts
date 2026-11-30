import { afterEach, expect, test, vi } from "vitest";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { pageOpenGraph, SITE_DESCRIPTION, siteOrigin } from "../src/lib/site";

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

test("API・マイページは検索に読ませず、共有リンクは SNS のために読ませ、地図の場所を伝える", () => {
  vi.stubEnv("APP_ORIGIN", "https://cometrix.example");
  const r = robots();
  const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
  expect(rule.disallow).toEqual(expect.arrayContaining(["/api/", "/me"]));
  // 共有リンクは読ませる（X などがカードの絵を取りに来る）。検索から外すのはページの noindex
  expect(rule.disallow).not.toContain("/s/");
  expect(r.sitemap).toBe("https://cometrix.example/sitemap.xml");
});

test("ページごとの SNS の題は、そのページの題と URL になる", () => {
  const og = pageOpenGraph("使い方・よくある質問 | Cometrix", "/help", "説明");
  expect(og).toMatchObject({
    title: "使い方・よくある質問 | Cometrix",
    url: "/help",
    description: "説明",
    siteName: "Cometrix",
    locale: "ja_JP",
  });
  expect(pageOpenGraph("利用規約 | Cometrix", "/terms").description).toBe(SITE_DESCRIPTION);
});
