import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("ergg-character-analysis-tier"));
  await page.goto("/ko/character/10?weapon=1");
  await page.getByRole("tab", { name: "개요", exact: true }).waitFor();
});

async function selectLabPatch(page: import("@playwright/test").Page) {
  await page.locator('select[data-voc-action="character_analysis_patch"]').selectOption("12.1");
  await expect(page.getByRole("radio", { name: /^불괴/ })).toBeChecked();
}

test("build selection updates local metrics and leaves inactive panels unmounted", async ({
  page,
}) => {
  const buildRequests: string[] = [];
  page.on("request", (request) => {
    if (/\/builds\/(equipment|traits|skills)\//.test(request.url()))
      buildRequests.push(request.url());
  });
  await expect(page.getByRole("tablist", { name: "실험체 분석 탭" }).getByRole("tab")).toHaveCount(
    4
  );
  await expect(page.getByRole("button", { name: "12.1 빌드 분석 보기" })).toBeVisible();
  await page.getByRole("button", { name: "12.1 빌드 분석 보기" }).click();
  await expect(page.getByRole("radio", { name: /^불괴/ })).toBeChecked();
  await expect(page.getByRole("tabpanel").filter({ visible: true })).toContainText("14.8%");
  await expect(page.getByRole("heading", { name: "키오스크 · 특수재료 1코어" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "일자별 킬 비중" })).toHaveCount(0);
  // The always-visible cheat sheet now loads static build aggregates before the detail tab.
  await expect.poll(() => buildRequests.length).toBeGreaterThan(0);

  await page.getByRole("radio", { name: /^치유 드론/ }).click();
  await expect(page.getByRole("tabpanel").filter({ visible: true })).toContainText("14.9%");
  await page.getByRole("tab", { name: "파워 & 상성" }).click();
  await expect(page.getByRole("heading", { name: "일자별 킬 비중" })).toBeVisible();
  await expect(page.getByRole("img", { name: "일자별 킬 비중" })).toContainText("39.5");
  await expect(
    page
      .getByRole("tabpanel")
      .filter({ visible: true })
      .getByRole("heading", { name: "상대하기 어려움" })
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "팀 회복 탄력성 분석" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "키오스크 · 특수재료 1코어" })).toHaveCount(0);

  await page.getByRole("radio", { name: /쌍절곤/ }).click();
  await expect(page).toHaveURL(/weapon=20/);
  await expect(page.getByRole("radio", { name: /^취약/ })).toBeChecked();
  await expect(page.getByRole("img", { name: "일자별 킬 비중" })).toContainText("41.3");
  await page.getByRole("tab", { name: "빌드 & 특성" }).click();
  await expect.poll(() => buildRequests.length).toBeGreaterThan(0);
  await page.getByRole("tab", { name: "패치 로그" }).click();
  await expect(page.getByRole("heading", { name: "패치 비교", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "패치 내역", exact: true })).toBeVisible();
});

test("tabs support manual keyboard activation and keep current patch data separate", async ({
  page,
}) => {
  const overview = page.getByRole("tab", { name: "개요", exact: true });
  const power = page.getByRole("tab", { name: "파워 & 상성" });
  await overview.focus();
  await overview.press("ArrowRight");
  await expect(power).toBeFocused();
  await expect(overview).toHaveAttribute("aria-selected", "true");
  await power.press("Enter");
  await expect(power).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "일자별 킬 비중" })).toHaveCount(0);
  await selectLabPatch(page);
  await expect(page.getByRole("heading", { name: "일자별 킬 비중" })).toBeVisible();
  await page.locator('select[data-voc-action="character_analysis_patch"]').selectOption("12.7");
  await expect(page.getByRole("radio", { name: /^불괴/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "일자별 킬 비중" })).toHaveCount(0);
});

test("mobile widths fit all tabs and dock below the site header", async ({ page }) => {
  await selectLabPatch(page);
  for (const width of [320, 375, 414, 768]) {
    await page.setViewportSize({ width, height: 900 });
    for (const label of ["개요", "파워 & 상성", "빌드 & 특성", "패치 로그"]) {
      await page.getByRole("tab", { name: label, exact: true }).click();
      await expect(page.getByRole("tab", { name: label, exact: true })).toHaveAttribute(
        "aria-selected",
        "true"
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
      ).toBe(true);
    }
  }
  await page.getByRole("tab", { name: "파워 & 상성" }).click();
  await page.getByRole("tablist", { name: "실험체 분석 탭" }).evaluate((tabs) => {
    // The cheat sheet height varies with preset wrapping and snapshot availability.
    window.scrollTo({
      top: window.scrollY + tabs.getBoundingClientRect().top + 100,
      behavior: "instant",
    });
  });
  await expect
    .poll(async () => {
      const header = await page.locator(".site-header").boundingBox();
      const tabs = await page.getByRole("tablist", { name: "실험체 분석 탭" }).boundingBox();
      return header && tabs ? Math.abs(tabs.y - (header.y + header.height)) : 999;
    })
    .toBeLessThanOrEqual(2);
});
