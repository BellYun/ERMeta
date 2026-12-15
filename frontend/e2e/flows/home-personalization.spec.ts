import { expect, test } from "@playwright/test";

const STORAGE_KEY = "ergg-focus-char-weapons";

test.describe("Flow: 내 실험체 풀 → 홈 패치 성적 개인화", () => {
  test("미등록 사용자에게는 홈에 내 실험체 섹션을 보여주지 않는다", async ({ page }) => {
    await page.addInitScript((key) => window.localStorage.removeItem(key), STORAGE_KEY);
    await page.goto("/ko");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("home-personalization-ready")).toHaveCount(0);
    await expect(page.getByTestId("home-personalization-empty")).toHaveCount(0);
  });

  test("저장된 풀을 홈과 조합 추천에서 동일하게 사용한다", async ({ page }) => {
    await page.addInitScript(({ key, value }) => window.localStorage.setItem(key, value), {
      key: STORAGE_KEY,
      value: JSON.stringify(["1:16"]),
    });
    await page.goto("/ko");

    const personalization = page.getByTestId("home-personalization-ready");
    await expect(personalization).toBeVisible();
    await expect(personalization.getByTestId("home-personalized-card")).toHaveCount(1);

    await personalization.getByRole("link", { name: "내 풀 편집" }).click();
    await expect(page).toHaveURL(/\/ko\/synergy-detail\?focusPool=open/);

    const pool = page.getByRole("dialog", { name: "내 실험체 풀" });
    await expect(pool).toBeVisible();
    await expect(pool.getByText("1개", { exact: true })).toBeVisible();
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");

    await page.keyboard.press("Escape");
    await expect(pool).toHaveCount(0);
    await expect(page).toHaveURL(/\/ko\/synergy-detail#focus-weapon-pool$/);
    await page.reload();
    await expect(page.getByRole("button", { name: "내 풀 수정" })).toBeVisible();
    await expect(pool).toHaveCount(0);
  });
});
