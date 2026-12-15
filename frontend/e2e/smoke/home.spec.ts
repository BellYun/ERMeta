import { expect, test } from "@playwright/test";

const hasSupabase = !!process.env.NEXT_PUBLIC_SUPABASE_URL;

test.describe("홈 페이지 스모크", () => {
  test("루트가 200을 반환하고 메인 히어로를 렌더한다", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBeLessThan(400);

    await expect(page).toHaveTitle(/이리와지지/);

    const heroTitle = page.getByRole("heading", { level: 1 });
    await expect(heroTitle).toBeVisible();
    await expect(heroTitle).toContainText("우리 팀의 조합까지");
  });

  test("GlobalFilter가 patch select + tier 버튼 세그먼트를 노출한다", async ({ page }) => {
    test.skip(process.env.PERF_LAB_ENABLED !== "1", "홈 필터 검증 페이지가 비활성화됨");

    await page.goto("/performance-lab/home-filter");

    const patchSelect = page.getByRole("combobox", { name: "패치 선택" });
    await expect(patchSelect).toBeVisible({ timeout: 15_000 });

    await expect(page.getByRole("radio", { name: "미스릴", exact: true })).toHaveCount(0);
    const diamond = page.getByRole("radio", { name: "다이아+", exact: true });
    const meteorite = page.getByRole("radio", { name: "메테오라이트+", exact: true });
    const mithril = page.getByRole("radio", { name: "미스릴+", exact: true });
    await expect(diamond.locator("img")).toHaveAttribute("src", "/images/tiers/diamond.webp");
    await expect(meteorite.locator("img")).toHaveAttribute("src", "/images/tiers/meteorite.webp");
    await expect(mithril.locator("img")).toHaveAttribute("src", "/images/tiers/mithril.webp");
  });

  test("티어 랭킹과 꿀챔 섹션이 순차 스트리밍되어 나타난다", async ({ page }) => {
    test.skip(!hasSupabase, "NEXT_PUBLIC_SUPABASE_URL 미주입 → 홈 통계 대시보드 미노출");

    await page.goto("/");

    await expect(page.getByRole("heading", { name: /이번 패치 떡상/ })).toBeVisible({
      timeout: 20_000,
    });

    await expect(page.getByRole("heading", { name: /캐릭터 순위/ })).toBeVisible({
      timeout: 20_000,
    });

    await expect(page.getByText("승률, 픽률, RP 변동 기준 상위 캐릭터")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText("메타 스코어 기반 종합 순위")).toBeVisible({
      timeout: 20_000,
    });
  });
});
