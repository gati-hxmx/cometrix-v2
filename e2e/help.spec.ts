import { expect, test } from "@playwright/test";
import { blockExternal, overflowPx, WIDTHS } from "./helpers";

// 使い方・よくある質問（#79）
for (const width of WIDTHS) {
  test(`${width}px：使い方のページが横にはみ出さない`, async ({ page }) => {
    await blockExternal(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.getByRole("link", { name: "使い方" }).click();
    await expect(page.getByRole("heading", { name: "使い方・よくある質問" })).toBeVisible();
    await page.screenshot({ path: `e2e-screenshots/help-${width}.png`, fullPage: true });
    expect(await overflowPx(page)).toBeLessThanOrEqual(0);
  });
}
