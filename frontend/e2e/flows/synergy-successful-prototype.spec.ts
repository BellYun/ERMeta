import { expect, test } from "@playwright/test";

test.describe("Flow: 3인 조합 특성 브레이크다운", () => {
  test("병합 샤드에 결과가 없으면 세 멤버의 12.1–12.2 대표 특성을 표시한다", async ({ page }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    const analysisRequests: string[] = [];
    page.on("request", (request) => {
      const pathname = new URL(request.url()).pathname;
      if (pathname.includes("/composition-affinity/")) {
        analysisRequests.push(pathname);
      }
    });
    await page.route("**/data/trio-cores/*/*.json.gz", (route) => route.fulfill({ status: 404 }));
    await page.route("**/data/trio-builder/*/*.json", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          version: 1,
          itemCount: 1,
          items: [[1, 16, 3, 21, 27, 16, 420, 118.44, 14364, 1344]],
        }),
      });
    });

    await page.goto("/synergy-detail?ally1=1&w1=16&ally2=3&w2=21");

    const card = page
      .locator('div[role="button"][tabindex="0"]')
      .filter({ has: page.locator('a[href^="/character/"]') })
      .first();
    await expect(card).toBeVisible({ timeout: 20_000 });
    const toggleHitArea = card.locator("[data-combo-toggle-hit-area]");
    await expect(toggleHitArea).toBeVisible();
    await Promise.all([
      page.waitForResponse("**/data/trio-cores/*/*.json.gz"),
      toggleHitArea.click(),
    ]);

    const breakdown = card.locator("xpath=following-sibling::div[@data-trait-breakdown]");
    await expect(breakdown).toBeVisible();
    await expect(breakdown.getByRole("img")).toHaveCount(3);
    for (const name of ["흡혈마", "불괴", "스텔라 차지"]) {
      await expect(breakdown.getByRole("img", { name, exact: true })).toBeVisible();
      await expect(breakdown.getByText(name, { exact: true })).toBeVisible();
    }
    await expect(page.locator("[data-composition-explanation]")).toHaveCount(0);
    await expect(
      page.locator("[data-nextjs-dialog], .vite-error-overlay, #webpack-dev-server-client-overlay")
    ).toHaveCount(0);
    for (const width of [320, 375, 414, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth > document.documentElement.clientWidth
          )
        )
        .toBe(false);
    }
    expect(runtimeErrors).toEqual([]);
    expect(analysisRequests).toEqual([]);
  });
});
