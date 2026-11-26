import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";

test("Luke's combat radar follows the requested trait and falls back when its radar is absent", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.removeItem("ergg-character-analysis-tier"));
  await page.route(/\/builds\/traits\/12\.1-22\.json\.gz$/, async (route) => {
    await route.fulfill({
      body: gzipSync(
        JSON.stringify([
          ["DIAMOND", 3, 7100501, 7110101, 7110401, 7010501, 7011101, 60, 6],
          ["DIAMOND", 3, 7000201, 7110101, 7110401, 7010501, 7011101, 30, 3],
          ["DIAMOND", 3, 7100201, 7110101, 7110401, 7010501, 7011101, 10, 1],
        ])
      ),
      contentType: "application/octet-stream",
    });
  });
  await page.goto("/ko/character/22?weapon=3");
  await expect(
    page.getByRole("radiogroup", { name: "무기군별 핵심 특성 선택" })
  ).toHaveAttribute("aria-busy", "false");
  await page.locator('select[data-voc-action="character_analysis_patch"]').selectOption("12.1");
  await expect(page.getByRole("radio", { name: /^응징/ })).toBeChecked();

  const radar = page.getByRole("img", { name: /루크.*5축 실전 특성 레이더/ });
  const value = (label: string) =>
    radar.locator("g").filter({ hasText: label }).locator("text").last();
  await expect(value("군중 제어")).toHaveText("61");

  await page.getByRole("radio", { name: /^취약/ }).click();
  await expect(page.getByRole("radio", { name: /^취약/ })).toBeChecked();
  await expect(value("군중 제어")).toHaveText("41");
  await expect(value("킬 결정력")).toHaveText("72");

  await page.getByRole("radio", { name: /^응징/ }).click();
  await expect(value("군중 제어")).toHaveText("61");
  await expect(value("킬 결정력")).toHaveText("57");

  await page.getByRole("radio", { name: /^불괴/ }).click();
  await expect(page.getByRole("radio", { name: /^불괴/ })).toBeChecked();
  await expect(value("군중 제어")).toHaveText("61");
  await expect(value("킬 결정력")).toHaveText("57");
});
