// @vitest-environment happy-dom

import { NextIntlClientProvider } from "next-intl";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ko from "@/../messages/ko.json";
import {
  RankDistributionBar,
  TrioDetailCollectingNotice,
  TrioPowerCurveChart,
} from "@/features/synergy/components/synergy-detail/TrioPerformanceCharts";
import { groupTrioWeaponResults } from "@/features/synergy/lib/trioWeaponGrouping";
import {
  filterTrioWeaponTuples,
  parseTrioWeaponTupleBucket,
  trioWeaponTupleToResult,
} from "@/features/synergy/lib/trioWeaponTuple";

// Keep chart labels stable as the published cohort changes between patches.
vi.mock("@/data/trio-power-cohort.json", () => {
  const cohortSize = 2_000;
  const dayKillsDesc = [8, 5, 3, 2.25].map((max) =>
    Array.from({ length: cohortSize }, (_, i) => (max * (cohortSize - i)) / cohortSize)
  );
  return { default: { minGames: 10, cohortSize, dayKillsDesc } };
});

function withLocale(charts: ReactNode) {
  return (
    <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
      {charts}
    </NextIntlClientProvider>
  );
}

function render(charts: ReactNode) {
  return renderToStaticMarkup(withLocale(charts));
}

function readTrioBucket(name: string) {
  if (name === "8-22") {
    return Promise.resolve(
      JSON.stringify({
        version: 1,
        itemCount: 1,
        items: [
          [
            8,
            22,
            52,
            24,
            87,
            24,
            159,
            24,
            -3326.6,
            692,
            [7, 14, 7, 1, 4, 5, 10, 9],
            [3.04, 1.81, 0.9, 0.91],
          ],
        ],
      })
    );
  }
  if (name === "6-8") {
    return Promise.resolve(
      JSON.stringify({
        version: 1,
        itemCount: 1,
        items: [
          [
            6,
            8,
            33,
            1,
            81,
            9,
            181,
            31,
            3093.3,
            746,
            [11, 12, 4, 7, 8, 11, 7, 7],
            [3.25, 2.13, 1.36, 1.18],
          ],
        ],
      })
    );
  }
  return Promise.reject(new Error(`Unexpected bucket: ${name}`));
}

describe("trio performance charts", () => {
  it("renders both charts using patch details from the merged bucket", async () => {
    const json = await readTrioBucket("8-22");
    const { items } = parseTrioWeaponTupleBucket(JSON.parse(json));
    const matching = filterTrioWeaponTuples(items, [
      { charCode: 52, weaponCode: 24 },
      { charCode: 87, weaponCode: 24 },
    ]);
    const [group] = groupTrioWeaponResults(matching.map(trioWeaponTupleToResult));
    expect(group.totalGames).toBe(159);
    expect(group.averageRank).toBeCloseTo(692 / 159);
    const detailGames = group.rankCounts!.reduce((sum, count) => sum + count, 0);
    const html = render(
      <>
        <TrioPowerCurveChart dayKills={group.dayKills!} detailGames={detailGames} />
        <RankDistributionBar rankCounts={group.rankCounts!} />
      </>
    );

    for (const label of [
      "상위 1%",
      "상위 50%",
      "하위 100%",
      "10판+ 조합 2,000개 기준 · 12.1–13.3 세부 수집 57판",
      "평균 총 팀 킬 6.7킬",
      "4일차+ 상위 60%",
      "3일차 상위 70%",
      "1일차: 상위 62% (#1,241 / 2,000 · 평균 3.0킬)",
      "2일차: 상위 64% (#1,277 / 2,000 · 평균 1.8킬)",
      "3일차: 상위 70% (#1,401 / 2,000 · 평균 0.9킬)",
      "4일차+: 상위 60% (#1,193 / 2,000 · 평균 0.9킬)",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("<linearGradient");
    expect(html).toContain('preserveAspectRatio="none"');
    expect(html).toContain('vector-effect="non-scaling-stroke"');
    expect(html.match(/stroke-dasharray="4 4"/g)).toHaveLength(3);
    expect(html.match(/12\.1–13\.3 세부 수집 57판/g)).toHaveLength(2);
    expect(html.match(/>BETA</g)).toHaveLength(2);
    expect(html).toContain("평균 #4.4등");
    expect(html).toContain("TOP 3 진입률 49.1%");
    expect(html).not.toMatch(/<title>|\stitle=|role="tooltip"/);
    expect(html.match(/data-rank-band="top"/g)).toHaveLength(3);
    expect(html.match(/data-rank-band="middle"/g)).toHaveLength(3);
    expect(html.match(/data-rank-band="bottom"/g)).toHaveLength(2);
  });

  it.each([
    { dayKills: [1, 1, 3, 2], peak: "3일차 상위 1%", rank: 1 },
    { dayKills: [2.5, 2.0, 1.8, 1.8], peak: "4일차+ 상위 20%", rank: 401 },
  ])("labels the peak for $dayKills", ({ dayKills, peak, rank }) => {
    const html = render(<TrioPowerCurveChart dayKills={dayKills} />);
    expect(html).toContain(peak);
    expect(html).toContain(`data-rank="${rank}" data-peak="true"`);
    expect(html.match(/data-peak="true"/g)).toHaveLength(1);
  });

  it("plots the first rank above the last rank", () => {
    const html = render(<TrioPowerCurveChart dayKills={[20, 0, 0, 20]} />);
    expect(html).toMatch(/data-rank="1" data-peak="true"><circle [^>]*cy="28"/);
    expect(html).toMatch(/data-rank="2000"><circle [^>]*cy="116"/);
  });

  it("shows a single peak and omits the trough when all ranks tie", () => {
    const html = render(<TrioPowerCurveChart dayKills={[20, 20, 20, 20]} />);
    expect(html).toContain("1일차 상위 1%");
    expect(html).toContain("피크");
    expect(html).not.toContain("저점");
    expect(html.match(/data-peak="true"/g)).toHaveLength(1);
  });

  it("ranks days with zero kills", () => {
    const html = render(<TrioPowerCurveChart dayKills={[0, 0, 0, 0]} />);
    expect(html).toContain("평균 총 팀 킬 0.0킬");
    expect(html).toContain("4일차+: 상위 100% (#2,000 / 2,000 · 평균 0.0킬)");
    expect(html).not.toMatch(/NaN|Infinity/);
  });

  it("decodes merged totals and per-day kills for a matching weapon pair", async () => {
    const json = await readTrioBucket("6-8");
    const { items } = parseTrioWeaponTupleBucket(JSON.parse(json));
    const matching = filterTrioWeaponTuples(items, [
      { charCode: 33, weaponCode: 1 },
      { charCode: 81, weaponCode: 9 },
    ]);
    expect(matching).toHaveLength(1);
    expect(matching[0].slice(6)).toEqual([
      181,
      31,
      3093.3,
      746,
      [11, 12, 4, 7, 8, 11, 7, 7],
      [3.25, 2.13, 1.36, 1.18],
    ]);
    expect(trioWeaponTupleToResult(matching[0]).averageRP).toBeCloseTo(3093.3 / 181 / 3);
  });

  it("renders a collection notice for missing 12.1–13.3 details", () => {
    const html = render(<TrioDetailCollectingNotice />);

    expect(html).toContain("12.1–13.3 세부 데이터 수집 중");
    expect(html).toContain(
      "일차별 팀 킬 파워그래프와 1~8등 등수 분포는 12.1–13.3 패치 경기가 누적되는 대로 자동 표시됩니다."
    );
  });
});

describe("trio chart tooltips", () => {
  const powerChart = <TrioPowerCurveChart dayKills={[20, 0, 0, 20]} />;
  const rankChart = <RankDistributionBar rankCounts={[1, 0, 0, 0, 2, 0, 0, 0]} />;
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  function mount(chart: ReactNode) {
    act(() => root.render(withLocale(chart)));
  }

  function tooltip() {
    return container.querySelector('[role="tooltip"]');
  }

  function moveMouse(target: Element, type: "mouseover" | "mouseout") {
    act(() => {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true }));
    });
  }

  it("immediately shows the day tooltip, guide and enlarged point on hover and clears them on leave", () => {
    mount(powerChart);
    const [first, , , last] = container.querySelectorAll("button");

    expect(tooltip()).toBeNull();
    moveMouse(first, "mouseover");
    expect(tooltip()?.textContent).toBe("1일차: 상위 1% (#1 / 2,000 · 평균 20.0킬)");
    expect(container.querySelector('line[stroke-dasharray="3 3"]')?.getAttribute("x1")).toBe("6%");
    expect(container.querySelector("circle[data-active]")?.getAttribute("r")).toBe("6.5");

    moveMouse(first, "mouseout");
    expect(tooltip()).toBeNull();
    expect(container.querySelector('line[stroke-dasharray="3 3"], circle[data-active]')).toBeNull();

    moveMouse(last, "mouseover");
    expect(tooltip()?.textContent).toBe("4일차+: 상위 1% (#1 / 2,000 · 평균 20.0킬)");
  });

  it("connects the focused day to its tooltip and clears the tooltip on blur", () => {
    mount(powerChart);
    const day = container.querySelector<HTMLButtonElement>('button[aria-label="2일차"]')!;
    act(() => day.focus());
    expect(tooltip()?.textContent).toContain("2일차: 상위 100%");
    expect(day.getAttribute("aria-describedby")).toBe(tooltip()?.id);

    act(() => day.blur());
    expect(tooltip()).toBeNull();
  });

  it("toggles the day by tap even when focus arrives before click and stops parent events", () => {
    const toggleCard = vi.fn();
    mount(
      <div onPointerDown={toggleCard} onPointerUp={toggleCard} onClick={toggleCard}>
        {powerChart}
      </div>
    );
    const day = container.querySelector("button")!;
    const tap = () => {
      act(() =>
        day.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }))
      );
      act(() => day.focus());
      act(() =>
        day.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }))
      );
      act(() => day.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
    };

    tap();
    expect(tooltip()?.textContent).toContain("1일차: 상위 1%");
    tap();
    expect(tooltip()).toBeNull();
    expect(toggleCard).not.toHaveBeenCalled();
  });

  it("immediately shows and clears rank details and highlighting when hovering a column", () => {
    mount(rankChart);
    const fifth = container.querySelectorAll("li")[4];
    const plot = fifth.querySelector('[aria-hidden="true"]')!;

    expect(tooltip()).toBeNull();
    moveMouse(plot, "mouseover");
    expect(tooltip()?.textContent).toBe("5등 · 2판 · 66.7%");
    expect(fifth.hasAttribute("data-active")).toBe(true);

    moveMouse(plot, "mouseout");
    expect(tooltip()).toBeNull();
    expect(fifth.hasAttribute("data-active")).toBe(false);
  });

  it("shows even a zero-game rank on focus and clears it on blur", () => {
    mount(rankChart);
    const eighth = container.querySelectorAll("li")[7];
    act(() => eighth.focus());
    expect(tooltip()?.textContent).toBe("8등 · 0판 · 0%");
    expect(eighth.getAttribute("aria-describedby")).toBe(tooltip()?.id);

    act(() => eighth.blur());
    expect(tooltip()).toBeNull();
  });
});
