import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "../src/lib/security-headers";

describe("securityHeaders", () => {
  it("本番ではよそのページへの埋め込みと eval を許さない", () => {
    const csp = contentSecurityPolicy(false);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("YouTube・Twitch のプレーヤーとサムネイルは読み込める", () => {
    const csp = contentSecurityPolicy(false);
    expect(csp).toMatch(/script-src [^;]*https:\/\/www\.youtube\.com/);
    expect(csp).toMatch(/script-src [^;]*https:\/\/embed\.twitch\.tv/);
    expect(csp).toMatch(/frame-src [^;]*https:\/\/player\.twitch\.tv/);
    expect(csp).toMatch(/img-src [^;]*https:\/\/i\.ytimg\.com/);
  });

  it("開発時だけ eval と HMR の接続を許す", () => {
    const csp = contentSecurityPolicy(true);
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toMatch(/connect-src [^;]*ws:/);
  });

  it("基本のヘッダーがそろっている", () => {
    const keys = securityHeaders().map((h) => h.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "Content-Security-Policy",
        "Strict-Transport-Security",
        "X-Content-Type-Options",
        "X-Frame-Options",
        "Referrer-Policy",
        "Permissions-Policy",
      ]),
    );
  });
});
