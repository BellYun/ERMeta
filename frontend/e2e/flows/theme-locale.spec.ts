import { expect, test } from "@playwright/test";

test.use({ colorScheme: "light" });

test("keeps the selected theme when the locale changes", async ({ page }, testInfo) => {
  await page.goto("/ko/about");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "light");

  if (testInfo.project.name === "chromium-mobile") {
    await page.getByRole("button", { name: "메뉴 열기" }).click();
  }

  await page.getByRole("button", { name: "다크모드로 전환" }).click();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(root).toHaveCSS("color-scheme", "dark");

  const languageSelect =
    testInfo.project.name === "chromium-mobile"
      ? page.getByRole("dialog", { name: "모바일 메뉴" }).getByRole("combobox", {
          name: "언어 선택",
        })
      : page.getByRole("banner").getByRole("combobox", { name: "언어 선택" });
  await expect(async () => {
    await languageSelect.selectOption("English");
    await expect(page).toHaveURL(/\/en\/about$/, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });

  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(root).toHaveCSS("color-scheme", "dark");
  if (testInfo.project.name !== "chromium-mobile") {
    await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
  }
  await expect.poll(() => page.evaluate(() => localStorage.getItem("ergg-theme"))).toBe("dark");
});

test("switches ranking styles and Tailwind dark utilities with the manual theme", async ({ page }, testInfo) => {
  await page.goto("/en");

  const rankings = page.locator(".tier-ranking-surface");
  const activeTab = page.locator('.tier-role-tabs [aria-selected="true"]');
  await expect(rankings).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(activeTab).toHaveCSS("color", "rgb(24, 32, 45)");

  // Exercise the compiled variant used by composition-lab, even when its affinity view is hidden.
  const probe = await page.evaluateHandle(() => {
    const element = document.createElement("span");
    element.className = "text-amber-700 dark:text-amber-300";
    element.hidden = true;
    document.body.append(element);
    return element;
  });
  const getProbeColor = () => probe.evaluate((element) => getComputedStyle(element).color);
  const lightColor = await getProbeColor();

  if (testInfo.project.name === "chromium-mobile") {
    await page.getByRole("button", { name: "Open menu" }).click();
  }
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(rankings).toHaveCSS("background-color", "rgb(25, 31, 41)");
  await expect(activeTab).toHaveCSS("color", "rgb(237, 241, 247)");
  await expect.poll(getProbeColor).not.toBe(lightColor);

  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(rankings).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(activeTab).toHaveCSS("color", "rgb(24, 32, 45)");
  await expect.poll(getProbeColor).toBe(lightColor);
});

test("syncs the trio builder across tabs and falls back to the system theme", async ({ page, context }) => {
  await page.goto("/en/trio-builder");

  const root = page.locator("html");
  const builder = page.locator("main > .page-shell");
  await expect(builder).toHaveCSS("background-color", "rgb(247, 248, 250)");
  await expect(builder).toHaveCSS("color-scheme", "light");

  const otherTab = await context.newPage();
  await otherTab.goto("/en/about");
  await otherTab.evaluate(() => localStorage.setItem("ergg-theme", "dark"));
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(builder).toHaveCSS("background-color", "rgb(17, 21, 28)");
  await expect(builder).toHaveCSS("color-scheme", "dark");

  await otherTab.evaluate(() => localStorage.removeItem("ergg-theme"));
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(builder).toHaveCSS("background-color", "rgb(247, 248, 250)");

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(builder).toHaveCSS("background-color", "rgb(17, 21, 28)");
});
