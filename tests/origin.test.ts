import { describe, expect, it } from "vitest";
import { isSameOrigin } from "../src/lib/origin";

const req = (h: Record<string, string>) =>
  new Request("http://x/api", { method: "POST", headers: h });

describe("isSameOrigin", () => {
  it("Origin がこのサイトなら通す", () => {
    expect(isSameOrigin(req({ host: "localhost:3000", origin: "http://localhost:3000" }))).toBe(
      true,
    );
  });

  it("Origin が無い・null・よそのサイトなら断る", () => {
    expect(isSameOrigin(req({ host: "localhost:3000" }))).toBe(false);
    expect(isSameOrigin(req({ host: "localhost:3000", origin: "null" }))).toBe(false);
    expect(isSameOrigin(req({ host: "localhost:3000", origin: "https://evil.example" }))).toBe(
      false,
    );
  });

  it("逆プロキシの X-Forwarded-Host・Proto から外の URL を作って比べる", () => {
    const h = { "x-forwarded-host": "cometrix.example", "x-forwarded-proto": "https" };
    expect(isSameOrigin(req({ ...h, origin: "https://cometrix.example" }))).toBe(true);
    expect(isSameOrigin(req({ ...h, origin: "http://cometrix.example" }))).toBe(false);
  });

  it("LAN の IP で開いても、ブラウザの Sec-Fetch-Site: same-origin なら通す", () => {
    const h = { host: "192.168.1.5:3000", origin: "http://192.168.1.5:3000" };
    expect(isSameOrigin(req(h))).toBe(false);
    expect(isSameOrigin(req({ ...h, "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(isSameOrigin(req({ ...h, "sec-fetch-site": "cross-site" }))).toBe(false);
  });
});
