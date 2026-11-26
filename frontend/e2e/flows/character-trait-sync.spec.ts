import { gzipSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import itemImages from "../../const/itemImageMap.json";

const FIRST_CORE = 7100201;
const SECOND_CORE = 7200301;
const firstEquipment = [110412, 202407, 201403, 203404, 204405];
const secondEquipment = [110501, 202515, 201527, 203514, 204504];

async function openBuilds(page: Page, { fallback = false } = {}) {
  await page.addInitScript(() => localStorage.removeItem("ergg-character-analysis-tier"));
  await page.route(/\/builds\/(equipment|traits|skills)\/12\.1-10\.json\.gz$/, async (route) => {
    const kind = route
      .request()
      .url()
      .match(/\/builds\/(\w+)\//)?.[1];
    const data =
      kind === "equipment"
        ? [
            ["DIAMOND", FIRST_CORE, ...firstEquipment, 60, 6, 180, 2400],
            [
              "DIAMOND",
              SECOND_CORE,
              ...secondEquipment.slice(0, 4),
              fallback ? null : secondEquipment[4],
              40,
              12,
              120,
              2000,
            ],
          ]
        : kind === "traits"
          ? [
              ["DIAMOND", 1, FIRST_CORE, 7110101, 7110401, 7010501, 7011101, 60, 6],
              ["DIAMOND", 1, SECOND_CORE, 7210101, 7210401, 7110101, 7110401, 40, 12],
            ]
          : {
              orders: [
                ["DIAMOND", 1, FIRST_CORE, [1010200, 1010300], 60, 6, 2400],
                ["DIAMOND", 1, SECOND_CORE, [1010400, 1010200], 40, 12, 2000],
              ],
              tactical: [],
            };
    await route.fulfill({
      body: gzipSync(JSON.stringify(data)),
      contentType: "application/octet-stream",
    });
  });
  await page.goto("/ko/character/10?weapon=1");
  await page.locator('select[data-voc-action="character_analysis_patch"]').selectOption("12.1");
  await expect(page.getByRole("radio", { name: /^불괴/ })).toBeChecked();
}

function cheatSheet(page: Page) {
  return page.getByRole("region", { name: "프리게임 치트시트", exact: true });
}

async function expectEquipment(page: Page, codes: number[]) {
  const equipment = cheatSheet(page)
    .getByRole("heading", { name: /주요 빌드 #1|무기군 최다 픽 장비/ })
    .locator("..");
  await expect(equipment.locator("li img")).toHaveCount(5);
  await expect
    .poll(() =>
      equipment
        .locator("li img")
        .evaluateAll((images) =>
          images.map((image) => decodeURIComponent(image.getAttribute("src") ?? ""))
        )
    )
    .toEqual(codes.map((code) => itemImages[String(code) as keyof typeof itemImages]));
}

test("preset selection synchronizes five equipment slots, runes, skills, first core and both matchups", async ({
  page,
}) => {
  await openBuilds(page);
  const sheet = cheatSheet(page);
  const first = page.getByRole("radio", { name: /^불괴/ });
  const second = page.getByRole("radio", { name: /^치유 드론/ });
  await expect(first).toContainText("60.0%");
  await expect(first).toContainText("승률 10.0%");
  await expect(second).toContainText("40.0%");
  await expect(second).toContainText("승률 30.0%");
  await expectEquipment(page, firstEquipment);
  await expect(sheet.locator("li[data-core] img")).toHaveAttribute("src", /7100201/);
  await expect(sheet.locator('tr:has(th:has-text("Q")) td[data-level="1"]')).toHaveAttribute(
    "data-learned",
    "true"
  );
  await expect(
    sheet.getByRole("heading", { name: "1코어 · 특수재료 분기" }).locator("..")
  ).toContainText("12.6%");
  await expect(page.locator('section[data-favorable="false"] a').first()).toHaveAttribute(
    "href",
    /\/character\/40$/
  );
  await expect(page.locator('section[data-favorable="true"] a').first()).toHaveAttribute(
    "href",
    /\/character\/73$/
  );

  await second.click();
  await expect(second).toBeChecked();
  await expectEquipment(page, secondEquipment);
  await expect(sheet.locator("li[data-core] img")).toHaveAttribute("src", /7200301/);
  await expect(sheet.locator('tr:has(th:has-text("E")) td[data-level="1"]')).toHaveAttribute(
    "data-learned",
    "true"
  );
  await expect(
    sheet.getByRole("heading", { name: "1코어 · 특수재료 분기" }).locator("..")
  ).toContainText("15.4%");
  await expect(page.locator('section[data-favorable="false"] a').first()).toHaveAttribute(
    "href",
    /\/character\/37$/
  );
  await expect(page.locator('section[data-favorable="true"] a').first()).toHaveAttribute(
    "href",
    /\/character\/13$/
  );

  await first.click();
  await second.click();
  await first.click();
  await expectEquipment(page, firstEquipment);
  await expect(sheet.locator("li[data-core] img")).toHaveAttribute("src", /7100201/);
});

test("equipment fallback preserves the selected rune, skill, first-core and matchup scopes", async ({
  page,
}) => {
  await openBuilds(page, { fallback: true });
  await page.getByRole("radio", { name: /^치유 드론/ }).click();
  await expectEquipment(page, firstEquipment);
  const sheet = cheatSheet(page);
  await expect(sheet).toContainText("해당 무기군의 최다 픽 장비");
  await expect(sheet.locator("li[data-core] img")).toHaveAttribute("src", /7200301/);
  await expect(sheet.locator('tr:has(th:has-text("E")) td[data-level="1"]')).toHaveAttribute(
    "data-learned",
    "true"
  );
  await expect(
    sheet.getByRole("heading", { name: "1코어 · 특수재료 분기" }).locator("..")
  ).toContainText("15.4%");
  await expect(page.locator('section[data-favorable="false"] a').first()).toHaveAttribute(
    "href",
    /\/character\/37$/
  );
});

test("preset tabs fit mobile widths and support arrow, Home and End navigation without scrolling", async ({
  page,
}, testInfo) => {
  await openBuilds(page);
  for (const width of [320, 375, 414, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const first = page.getByRole("radio", { name: /^불괴/ });
    const second = page.getByRole("radio", { name: /^치유 드론/ });
    await expect(second).toContainText("40.0%");
    await first.focus();
    const scrollY = await page.evaluate(() => window.scrollY);
    await first.press("ArrowRight");
    await expect(second).toBeChecked();
    await expect(second).toBeFocused();
    await second.press("End");
    await page
      .getByRole("radiogroup", { name: "무기군별 핵심 특성 선택" })
      .getByRole("radio")
      .last()
      .press("Home");
    await expect(first).toBeFocused();
    await expect(first).toBeChecked();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`presets-${width}.png`) });
  }
});
