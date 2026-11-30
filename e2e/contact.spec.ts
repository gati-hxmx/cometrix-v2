import { expect, test } from "@playwright/test";
import { blockExternal, overflowPx, WIDTHS } from "./helpers";

// お問い合わせ（#81）。e2e では送り先のトークンも連絡先のメールも入れない
for (const width of WIDTHS) {
  test(`${width}px：お問い合わせの画面が横にはみ出さない`, async ({ page }) => {
    await blockExternal(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/contact");
    await expect(page.getByRole("heading", { name: "お問い合わせ" })).toBeVisible();
    await page.screenshot({ path: `e2e-screenshots/contact-${width}.png`, fullPage: true });
    expect(await overflowPx(page)).toBeLessThanOrEqual(0);
  });
}

test("一番下のリンクから開き、種類を選んで送る", async ({ page }) => {
  await blockExternal(page);
  await page.goto("/");
  await page.getByRole("link", { name: "お問い合わせ" }).click();
  await expect(page).toHaveURL(/\/contact\?from=%2F$/);

  const send = page.getByRole("button", { name: "送る" });
  await expect(page.getByRole("button", { name: "うまく動かない" })).toHaveAttribute("aria-pressed", "true");
  await expect(send).toBeDisabled();

  await page.getByRole("button", { name: "こうしてほしい" }).click();
  await expect(page.getByRole("button", { name: "こうしてほしい" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("内容").fill("ランキングを週ごとに見たい");
  await expect(page.getByText("13 / 2,000 文字")).toBeVisible();
  await send.click();
  // e2e では連絡先のメールを入れないので、「時間をおいて」の案内になる
  await expect(page.locator(".toast")).toContainText("時間をおいてから");
});

test("開いた画面の道筋を添えて送り、届いたら「届きました」に変わる", async ({ page }) => {
  await blockExternal(page);
  let sent: { page?: string } | null = null;
  // 本物の GitHub には送らず、届いたことにする
  await page.route("**/api/feedback", async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
  });
  await page.goto("/compare");
  await page.getByRole("link", { name: "お問い合わせ" }).click();
  await expect(page).toHaveURL(/\/contact\?from=%2Fcompare$/);
  await page.getByLabel("内容").fill("比べる画面で色を変えたい");
  await page.getByRole("button", { name: "送る" }).click();
  await expect(page.getByText("届きました。ありがとうございます。")).toBeVisible();
  expect(sent).toMatchObject({ page: "/compare", kind: "bug" });
});
