import { gzipSync } from "node:zlib";
import { test, expect, type Page } from "@playwright/test";

const bucketRoute = "**/data/trio-builder/*/*.json";

const pools = [
  [
    { charCode: 1, weaponCode: 14 },
    { charCode: 2, weaponCode: 9 },
  ],
  [
    { charCode: 1, weaponCode: 14 },
    { charCode: 2, weaponCode: 9 },
  ],
  [
    { charCode: 3, weaponCode: 16 },
    { charCode: 4, weaponCode: 3 },
  ],
];
const trioUrl = `/trio-builder?pools=${encodeURIComponent(JSON.stringify(pools))}`;

for (const width of [360, 393, 1024, 1440, 1920]) {
  test(`recommendation links keep identical bounds on both pages at ${width}px`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile !== (width < 640), "Match the viewport to the touch or desktop project.");
    await page.setViewportSize({ width, height: 800 });
    const navigation = page.getByRole("navigation", { name: "추천 방식" });
    const pick = navigation.getByRole("link", { name: "내 픽 추천" });
    const trio = navigation.getByRole("link", { name: "3인큐 조합 추천", exact: false });
    const bounds = () =>
      Promise.all([navigation.boundingBox(), pick.boundingBox(), trio.boundingBox()]);
    const openPage = async (url: string) => {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await navigation.waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
    };

    await openPage("/synergy-detail");
    await expect(pick).toHaveAttribute("aria-current", "page");
    await expect(trio).toHaveAttribute("href", "/trio-builder");
    const initial = await bounds();
    expect(initial.every(Boolean)).toBe(true);

    await openPage("/trio-builder");
    await expect(trio).toHaveAttribute("aria-current", "page");
    await expect(pick).toHaveAttribute("href", "/synergy-detail");
    await expect.poll(bounds).toEqual(initial);

    await openPage("/synergy-detail");
    await expect(pick).toHaveAttribute("aria-current", "page");
    await expect.poll(bounds).toEqual(initial);
  });
}

test("expands the shared card with ordered traits and charts and measures the next row", async ({
  page,
  isMobile,
}) => {
  const arrangedPools = [pools[0]!.slice(1), pools[1]!.slice(0, 1), pools[2]];
  await page.route(bucketRoute, (route) =>
    route.fulfill({
      json: {
        version: 1,
        itemCount: 1,
        items: [[1, 14, 2, 9, 3, 16, 20, 4, 600, 80, [4, 2, 4, 2, 2, 2, 2, 2], [2, 3, 1, 1]]],
      },
    })
  );
  let shardLoads = 0;
  await page.route("**/data/trio-cores/*/*.json.gz", (route) => {
    shardLoads += 1;
    return route.fulfill({
      body: gzipSync(
        JSON.stringify({
          "1:14|2:9|3:16": [[1, [[7200501, 7000701, 7100401, 20, 4, 600, 80]]]],
        })
      ),
    });
  });
  await page.goto(`/trio-builder?pools=${encodeURIComponent(JSON.stringify(arrangedPools))}`);
  const sort = page.getByRole("group", { name: "정렬" });
  await expect(sort.getByRole("button")).toHaveText([
    "티어 점수",
    "평균 RP",
    "승률",
    "평균 순위",
    "게임 수",
  ]);
  await expect(sort.getByRole("button", { name: "티어 점수" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await page.getByRole("button", { name: "가능한 조합 모두 보기" }).click();
  const [card, noSample] = [0, 1].map((index) => page.getByTestId("trio-assignment").nth(index));
  const comparison = page.locator(".composition-comparison-scroll");
  await expect(comparison).toHaveAttribute("data-sort-by", "tierScore");
  await expect(card.getByRole("link")).toHaveCount(3);
  await expect(card.getByRole("link").nth(0)).toHaveAttribute("href", /\/character\/2\?weapon=9$/);
  await expect(card.getByRole("link").nth(1)).toHaveAttribute("href", /\/character\/1\?weapon=14$/);
  await expect(card.getByRole("link").nth(2)).toHaveAttribute("href", /\/character\/3\?weapon=16$/);
  await expect(card.locator("[data-recommended]")).toHaveCount(0);
  await expect(noSample.getByText("표본 없음")).toBeVisible();
  expect(shardLoads).toBe(0);

  const toggle = card.locator("[data-combo-toggle-hit-area]");
  if (isMobile) await toggle.tap();
  else await toggle.click();
  const breakdown = card.locator("[data-trait-breakdown]");
  await expect(breakdown).toBeVisible();
  await expect(breakdown.getByRole("heading", { name: "일차별 팀 킬 순위" })).toBeVisible();
  await expect(breakdown.getByRole("heading", { name: "1~8등 등수 분포" })).toBeVisible();
  const traitNames = breakdown.locator(".composition-trait-row__item > [title]");
  await expect(traitNames).toHaveText(["액셀러레이터", "헌신", "빛의 수호"]);
  const traits = breakdown.locator(".composition-trait-row__item img");
  for (const [index, code] of [7000701, 7200501, 7100401].entries()) {
    await expect(traits.nth(index)).toHaveAttribute("src", new RegExp(`TraitSkillIcon_${code}`));
  }
  expect(shardLoads).toBe(1);
  const gap = async () => {
    const [expandedBounds, nextBounds] = await Promise.all([
      card.boundingBox(),
      noSample.boundingBox(),
    ]);
    return Math.abs(nextBounds!.y - (expandedBounds!.y + expandedBounds!.height));
  };
  await expect.poll(gap).toBeLessThan(1);
  if (isMobile) await toggle.tap();
  else await toggle.click();
  await expect(breakdown).toBeHidden();
  await expect.poll(gap).toBeLessThan(1);
});

test("builds every assignment including missing records and restores pools", async ({ page }) => {
  await page.route(bucketRoute, (route) =>
    route.fulfill({
      json: { version: 1, itemCount: 1, items: [[1, 14, 2, 9, 3, 16, 20, 4, 600, 80]] },
    })
  );
  await page.goto(trioUrl);
  await page.getByRole("button", { name: "가능한 조합 모두 보기" }).click();
  await expect(page.getByTestId("trio-assignment")).toHaveCount(4);
  await expect(page.getByRole("status")).toContainText("가능한 조합 4개 · 통계가 있는 조합 2개");
  await expect(page.getByTestId("trio-assignment").first()).toContainText("+10.0");
  await expect(page.getByText("표본 없음", { exact: true })).toHaveCount(2);
  const a = page.getByRole("region", { name: "A 실험체 폭", exact: true });
  await a.getByRole("button", { name: "실험체 폭 편집" }).click();
  await a.getByRole("textbox").fill("재키");
  await a.getByRole("button", { name: "재키 · 도끼", exact: true }).click();
  await expect(page.getByTestId("trio-assignment")).toHaveCount(0);
  await page.reload();
  await expect(a.getByRole("button", { name: "아야 · 권총 선택 해제" })).toBeVisible();
  await page.getByRole("button", { name: "가능한 조합 모두 보기" }).click();
  await expect(page.getByTestId("trio-assignment")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  await page.screenshot({
    path: test.info().outputPath("trio-builder.png"),
    fullPage: true,
  });
});
test("handles failure and ignores a late response after pool changes", async ({ page }) => {
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const requested = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route(bucketRoute, async (route) => {
    started();
    await waiting;
    await route.fulfill({ json: { version: 1, itemCount: 0, items: [] } }).catch(() => {});
  });
  await page.goto(trioUrl);
  await page.getByRole("button", { name: "가능한 조합 모두 보기" }).click();
  await requested;
  await page
    .getByRole("region", { name: "A 실험체 폭", exact: true })
    .getByRole("button", { name: "초기화" })
    .click();
  release();
  await expect(page.getByRole("button", { name: "가능한 조합 모두 보기" })).toBeDisabled();
  await expect(page.getByTestId("trio-assignment")).toHaveCount(0);
  await page.unroute(bucketRoute);
  await page.route(bucketRoute, (route) =>
    route.fulfill({ status: 500, json: { error: "unavailable" } })
  );
  await page.goto(trioUrl);
  await page.getByRole("button", { name: "가능한 조합 모두 보기" }).click();
  await expect(page.getByRole("status")).toContainText("통계를 불러오지 못했습니다");
  await expect(page.getByText("표본 없음", { exact: true })).toHaveCount(0);
});

async function checkDesktopTrioLayout(page: Page, width: number, height: number, panelWidth: number) {
  await page.setViewportSize({ width, height });
  let complete = () => {};
  const pending = new Promise<void>((resolve) => {
    complete = resolve;
  });
  await page.route(bucketRoute, async (route) => {
    await pending;
    await route.fulfill({
      json: {
        version: 1,
        itemCount: 2,
        items: [
          [1, 14, 2, 9, 3, 16, 20, 4, 600, 80],
          [1, 14, 2, 9, 4, 3, 6, 3, -72, 18],
        ],
      },
    });
  });
  await page.goto(trioUrl);
  const body = page.getByTestId("trio-results-body");
  const sort = page.getByRole("group", { name: "정렬" });
  const generate = page.getByRole("button", { name: "가능한 조합 모두 보기" });
  await expect(generate).toBeEnabled();
  await expect(body.getByRole("status")).toContainText("세 명의 실험체 폭을 등록하고");
  await expect(sort.getByRole("button", { name: "티어 점수" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const ad = page.locator('[data-ad-slot-name="trio_builder_top"]');
  expect((await ad.boundingBox())!.y).toBeLessThan((await body.boundingBox())!.y);
  const scrollToGenerate = async () => {
    await generate.scrollIntoViewIfNeeded();
    await expect(page.locator(".site-header")).toHaveAttribute(
      "data-announcement-collapsed",
      "true"
    );
  };
  await scrollToGenerate();

  const readLayout = () =>
    page.evaluate(() => {
      const selectors = [
        '[aria-labelledby="trio-pools-title"]',
        '[aria-labelledby="trio-results-title"]',
        '[role="group"][aria-label="정렬"]',
        '[data-testid="trio-results-body"]',
        ".site-footer",
      ];
      // The site announcement expands or collapses separately as the browser scrolls.
      const shellTop = document.querySelector(".composition-studio")!.getBoundingClientRect().top;
      return selectors.map((selector) => {
        const { left, top, height, width } = document
          .querySelector(selector)!
          .getBoundingClientRect();
        return { left, top: top - shellTop, height, width };
      });
    });
  const initial = await readLayout();
  expect(initial[0]!.width).toBe(panelWidth);
  expect(initial[0]!.height).toBe(initial[1]!.height);
  expect(initial[0]!.top).toBe(initial[1]!.top);
  expect(initial[3]!.height).toBeCloseTo(Math.min(768, Math.max(464, height * 0.7)), 1);
  const expectStableLayout = () => expect.poll(readLayout).toEqual(initial);

  await generate.click();
  await expect(body.getByRole("status")).toContainText("조합 데이터 로딩 중");
  await expectStableLayout();
  complete();
  const first = body.getByTestId("trio-assignment").first();
  const expectMetricColor = async (metric: string, token: string) => {
    const colors = await first.locator(`[data-stat="${metric}"]`).evaluate((node, variable) => {
      const sample = document.createElement("span");
      sample.style.color = `var(${variable})`;
      node.append(sample);
      const colors = [getComputedStyle(node).color, getComputedStyle(sample).color];
      sample.remove();
      return colors;
    }, token);
    expect(colors[0]).toBe(colors[1]);
  };
  await expect(first).toContainText("+10.0");
  await expect(first.getByText("2티어", { exact: true })).toBeVisible();
  await expectMetricColor("rp", "--color-stat-up");
  await expectMetricColor("win-rate", "--color-stat-up");
  await expectStableLayout();

  const winRate = sort.getByRole("button", { name: "승률" });
  await winRate.click();
  await expect(winRate).toHaveAttribute("aria-pressed", "true");
  await expect(first).toContainText("-4.0");
  await expect(first.getByText("소표본", { exact: true })).toBeVisible();
  await expectMetricColor("rp", "--color-danger");
  await expectMetricColor("averageRank", "--color-accent-foreground");
  await expectStableLayout();

  await page.unroute(bucketRoute);
  await page.route(bucketRoute, (route) => route.fulfill({ status: 500, body: "Unavailable" }));
  await generate.click();
  await expect(body.getByRole("status")).toContainText("통계를 불러오지 못했습니다");
  await expectStableLayout();

  await page.unroute(bucketRoute);
  await page.route(bucketRoute, (route) =>
    route.fulfill({ json: { version: 1, itemCount: 0, items: [] } })
  );
  const samePickPools = pools.map(() => [pools[0]![0]]);
  await page.goto(`/trio-builder?pools=${encodeURIComponent(JSON.stringify(samePickPools))}`);
  await expect(generate).toBeEnabled();
  await scrollToGenerate();
  const beforeEmpty = await readLayout();
  await generate.click();
  await expect(body.getByRole("status")).toContainText(
    "서로 다른 실험체로 구성할 수 있는 조합이 없습니다"
  );
  await expect.poll(readLayout).toEqual(beforeEmpty);

  const pool = page.getByRole("region", { name: "A 실험체 폭", exact: true });
  await pool.getByRole("button", { name: "실험체 폭 편집" }).click();
  expect((await pool.locator("label + div").boundingBox())!.height).toBeCloseTo(
    Math.min(height * 0.52, 440),
    1
  );
}

for (const [width, height, panelWidth] of [
  [1024, 768, 320],
  [1440, 900, 340],
] as const) {
  test(`desktop generation and sorting keep panels and footer fixed at ${width}px`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "The fixed result body starts at the desktop breakpoint.");
    await checkDesktopTrioLayout(page, width, height, panelWidth);
  });
}

for (const width of [360, 393]) {
  test(`mobile layout fits ${width}px and keeps the active third metric`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "Use the mobile Chromium project for its touch viewport.");
    await page.setViewportSize({ width, height: 780 });
    await page.route(bucketRoute, (route) =>
      route.fulfill({
        json: { version: 1, itemCount: 1, items: [[1, 14, 2, 9, 3, 16, 1234, 240, 36000, 4000]] },
      })
    );
    await page.goto(trioUrl);
    await expect(page.getByRole("heading", { name: "팀원 실험체 폭" })).toBeInViewport();
    await expect(
      page.getByText("같은 실험체가 겹치는 조합은 제외합니다", { exact: false })
    ).toBeHidden();
    const body = page.getByTestId("trio-results-body");
    await expect.poll(() =>
      body.evaluate((node) => {
        const ad = document.querySelector('[data-ad-slot-name="trio_builder_top"]');
        return ad ? ad.getBoundingClientRect().top - node.getBoundingClientRect().top : 0;
      })
    ).toBeGreaterThan(0);
    const pool = page.getByRole("region", { name: "A 실험체 폭", exact: true });
    const editPool = pool.getByRole("button", { name: "실험체 폭 편집" });
    await editPool.tap();
    expect((await pool.locator("label + div").boundingBox())!.height).toBeCloseTo(
      Math.min(780 * 0.46, 360),
      1
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await pool.getByRole("button", { name: "선택 닫기" }).tap();
    await page.getByRole("button", { name: "가능한 조합 모두 보기" }).tap();

    const card = page.getByTestId("trio-assignment").first();
    const games = card.locator('[data-stat="totalGames"]');
    const averageRank = card.locator('[data-stat="averageRank"]');
    const comparison = body.locator("[data-sort-by]");
    await expect(games).toHaveText("1,234");
    await expect(games).toBeVisible();
    await expect(averageRank).toBeHidden();
    await expect(card.getByRole("link").first().locator("div").first()).toHaveCSS("width", "26px");
    await expect(games).toHaveCSS("font-size", "12.5px");
    const expectNoOverflow = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      expect(await comparison.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
    };
    await expectNoOverflow();

    await page
      .getByRole("group", { name: "정렬" })
      .getByRole("button", { name: "평균 순위" })
      .tap();
    await expect(averageRank).toBeVisible();
    await expect(games).toBeHidden();
    await expectNoOverflow();
    expect(
      (await body.getByText("다이아몬드 이상 누적 표본", { exact: false }).boundingBox())!.y
    ).toBeGreaterThan((await page.getByTestId("trio-assignment").last().boundingBox())!.y);
  });
}

test("pool picker virtualizes candidates and supports search keys on reopen", async ({
  page,
  isMobile,
}) => {
  await page.goto(trioUrl);
  const a = page.getByRole("region", { name: "A 실험체 폭", exact: true });
  const edit = a.getByRole("button", { name: "실험체 폭 편집" });
  const search = a.getByRole("textbox");
  const options = a.locator("button[aria-pressed]");
  const jackie = a.getByRole("button", { name: "재키 · 도끼 선택 해제", exact: true });
  await expect(jackie).toBeVisible();
  if (isMobile) await edit.tap();
  else await edit.click();
  await expect(options.first()).toBeVisible();
  expect(await options.count()).toBeLessThan(60);
  const start = await options.first().getAttribute("aria-label");

  await search.fill("재키 · 도끼");
  await expect(options).toHaveCount(1);
  await search.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(jackie).toBeVisible();
  await expect(search).toHaveValue("재키 · 도끼");
  await search.press("Enter");
  await expect(jackie).toHaveCount(0);
  await expect(search).toHaveValue("");

  await search.fill("아야");
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await search.press("Escape");
  await expect(edit).toBeFocused();
  await expect(search).toHaveCount(0);
  await edit.click();
  await expect(options.first()).toHaveAttribute("aria-label", start!);
  await expect(options.first()).toBeVisible();

  if (isMobile) {
    await search.fill("재키 · 도끼");
    await options.getByText("재키", { exact: true }).tap();
    await expect(jackie).toBeVisible();
    await expect(options).toHaveAttribute("aria-pressed", "true");
  }
});
