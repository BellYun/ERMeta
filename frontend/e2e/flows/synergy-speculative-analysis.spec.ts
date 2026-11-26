import { expect, test, type Page } from "@playwright/test";

const SPECULATION_COMPLETED_MARK = "ermeta-speculative-analysis-completed";
const CLICK_TO_READY_MEASURE = "ermeta-synergy-candidate-click-to-analysis-ready";

async function mockAnalysisInputs(page: Page) {
  await page.route("**/data/trio-builder/*/*.json", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        version: 1,
        itemCount: 2,
        items: [
          [1, 16, 2, 9, 76, 3, 120, 31.8, 3312, 408],
          [1, 16, 4, 2, 76, 3, 90, 20.79, 1998, 351],
        ],
      }),
    });
  });
}

test.describe("Flow: Top-1 speculative composition analysis", () => {
  test("분석이 비활성화된 동안 후보 카드를 펼쳐도 분석 측정을 남기지 않는다", async ({ page }) => {
    await mockAnalysisInputs(page);
    await page.goto("/synergy-detail?ally1=1&w1=16&ally2=76&w2=3");

    const cards = page
      .locator('div[role="button"][tabindex="0"]')
      .filter({ has: page.locator('a[href^="/character/"]') });
    await expect(cards).toHaveCount(2, { timeout: 20_000 });
    for (const card of await cards.all()) {
      await card.locator("[data-combo-toggle-hit-area]").click();
      await expect(card).toHaveAttribute("aria-expanded", "true");
    }

    const analysisEntries = await page.evaluate(
      ([speculationMark, analysisPrefix]) =>
        performance
          .getEntries()
          .filter(({ name }) => name === speculationMark || name.startsWith(analysisPrefix))
          .map(({ name }) => name),
      [SPECULATION_COMPLETED_MARK, CLICK_TO_READY_MEASURE]
    );
    expect(analysisEntries).toEqual([]);
  });
});
