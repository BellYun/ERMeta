// @vitest-environment happy-dom

import { NextIntlClientProvider } from "next-intl";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ko from "@/../messages/ko.json";
import {
  createSmoothSpline,
  PowerCurve,
} from "@/features/character/components/BuildAnalysisPanels";
import {
  createCharacterPowerRankIndex,
  normalizeCharacterLabData,
  type CharacterLabBuild,
} from "@/features/character/lib/characterAnalysisData";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

const daily = (day1: number | null, day2: number | null, sampleGames = 10) => ({
  sampleGames,
  powerCurve: { killShareByDay: { day1, day2 } },
});
function powerCurve(build: CharacterLabBuild | null, pickRate?: number | null) {
  return (
    <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
      <PowerCurve build={build} pickRate={pickRate} />
    </NextIntlClientProvider>
  );
}

function render(build: CharacterLabBuild | null, pickRate?: number | null) {
  return renderToStaticMarkup(powerCurve(build, pickRate));
}

describe("relative power ranks", () => {
  it("uses Catmull-Rom control points and handles sparse runs without invalid coordinates", () => {
    expect(createSmoothSpline([])).toBe("");
    expect(createSmoothSpline([{ x: 50, y: 44 }])).toBe("M50,44");
    expect(
      createSmoothSpline([
        { x: 0, y: 44 },
        { x: 100, y: 144 },
      ])
    ).toBe("M0,44 L100,144");
    expect(
      createSmoothSpline([
        { x: 0, y: 144 },
        { x: 50, y: 44 },
        { x: 100, y: 94 },
      ])
    ).toBe("M0,144 C8.3,127.3 33.3,52.3 50.0,44.0 C66.7,35.7 91.7,85.7 100.0,94.0");
  });

  it("uses the identical spline for the line and area, keeping missing phases disconnected", () => {
    const build = normalizeCharacterLabData(10, { "10_1_1": daily(40, 20) }, {}).builds[0];
    build.power.ranks = [
      { phase: "D1D", rank: 3, total: 3 },
      { phase: "D1N", rank: 1, total: 3 },
      { phase: "D2D", rank: 2, total: 3 },
      { phase: "D2N", rank: null, total: 0 },
      { phase: "D3D", rank: 2, total: 3 },
      { phase: "D3N", rank: 3, total: 3 },
      { phase: "D4D", rank: 1, total: 3 },
    ];
    const html = render(build, 10);
    const line = html.match(/<path d="([^"]+)"[^>]*vector-effect="non-scaling-stroke"/)![1];
    const area = html.match(/<path d="([^"]+)" fill="url\(#[^"]+\)"/)![1];
    expect(line.match(/C/g)).toHaveLength(4);
    expect(line.match(/M/g)).toHaveLength(2);
    expect(line).not.toContain("L");
    const curves = line.split(" M").map((run, index) => (index === 0 ? run : `M${run}`));
    for (const curve of curves) expect(area).toContain(curve);
    expect(area.match(/Z/g)).toHaveLength(2);
    expect(html).not.toMatch(/NaN|Infinity/);
  });

  it("compares mainstream character/weapon/trait builds before selecting one character", () => {
    const raw = {
      "10_1_1": daily(40, 20),
      "10_1_2": daily(40, 30),
      "20_2_1": daily(50, 10),
      "30_3_1": daily(100, 100, 0), // Unsampled builds cannot lead the ranking.
      "40_4_1": { sampleGames: 10, powerCurve: { D1D: 1000 } }, // Different metric.
      "50_5_1": { ...daily(100, 100), buildKey: "50_5_2" }, // Invalid key.
    };
    const data = normalizeCharacterLabData(10, raw, {});
    expect(data.builds).toHaveLength(2);
    expect(data.builds[0].power.ranks).toEqual([
      { phase: "day1", rank: 2, total: 3 },
      { phase: "day2", rank: 2, total: 3 },
      { phase: "day3", rank: null, total: 0 },
      { phase: "day4Plus", rank: null, total: 0 },
    ]);
    expect(data.builds[1].power.ranks?.[0]).toEqual({ phase: "day1", rank: 2, total: 3 });
    expect(data.builds[1].power.ranks?.[1]).toEqual({ phase: "day2", rank: 1, total: 3 });
    expect(normalizeCharacterLabData(20, raw, {}).builds[0].power.ranks?.slice(0, 2)).toEqual([
      { phase: "day1", rank: 1, total: 3 },
      { phase: "day2", rank: 3, total: 3 },
    ]);
  });

  it("excludes rare and under-sampled main traits from ranks and the chart", () => {
    const raw = {
      "10_1_1": daily(40, 20, 990),
      "10_1_2": daily(100, 100, 10), // Enough samples, but only a 1% weapon pick rate.
      "20_1_1": daily(100, 100, 9), // A 100% weapon pick rate, but too few samples.
      "30_1_1": daily(60, null, 10),
    };
    const index = createCharacterPowerRankIndex(raw);
    expect([...index.keys()]).toEqual(["10_1_1", "30_1_1"]);
    expect(index.get("10_1_1")?.slice(0, 2)).toEqual([
      { phase: "day1", rank: 2, total: 2 },
      { phase: "day2", rank: 1, total: 1 },
    ]);
    for (const character of [10, 20]) {
      const build = normalizeCharacterLabData(character, raw, {}).builds.find(
        (build) => build.buildKey === (character === 10 ? "10_1_2" : "20_1_1")
      )!;
      expect(build.power.ranks).toEqual([]);
      expect(render(build, 100)).toBe("");
    }
  });

  it("computes main-trait pick rates per character and weapon, including both thresholds", () => {
    const raw = {
      "10_1_1": daily(40, 20, 10), // Exactly 10% of this character/weapon's 100 games.
      "10_1_2": daily(90, 80, 90),
      "10_2_1": daily(70, 60, 10), // Another weapon has its own denominator.
      "20_1_1": daily(50, 30, 10), // Another character has its own denominator.
    };
    const index = createCharacterPowerRankIndex(raw);
    expect(index.size).toBe(4);
    expect(index.get("10_1_1")?.slice(0, 2)).toEqual([
      { phase: "day1", rank: 4, total: 4 },
      { phase: "day2", rank: 4, total: 4 },
    ]);
    expect(index.get("10_2_1")?.[0]).toEqual({ phase: "day1", rank: 2, total: 4 });
    const build = normalizeCharacterLabData(10, raw, {}).builds.find(
      (build) => build.buildKey === "10_1_1"
    )!;
    expect(render(build, 10)).toContain("상위 100% (#4 / 4)");
  });

  it("counts rare and unmeasured builds in weapon totals before filtering the rank cohort", () => {
    const raw = {
      "10_1_1": daily(100, 100, 10),
      "10_1_2": { sampleGames: 90 },
      "10_1_3": daily(100, 100, 1), // This sample takes the first build just below 10%.
      "20_1_1": daily(40, 20, 10),
    };
    const index = createCharacterPowerRankIndex(raw);
    expect(index.has("10_1_1")).toBe(false);
    expect(index.has("10_1_3")).toBe(false);
    expect(index.get("20_1_1")?.slice(0, 2)).toEqual([
      { phase: "day1", rank: 1, total: 1 },
      { phase: "day2", rank: 1, total: 1 },
    ]);
  });

  it("keeps the main-trait aggregate as one build and ignores secondary-trait keys", () => {
    const index = createCharacterPowerRankIndex({
      "10_1_1": daily(40, 20, 10),
      "10_1_2": daily(50, 30, 90),
      "10_1_1_101_102": daily(100, 100, 10000),
      "10_1_1_103_104": daily(100, 100, 10000),
    });
    expect([...index.keys()]).toEqual(["10_1_1", "10_1_2"]);
    expect(index.get("10_1_1")?.[0]).toEqual({ phase: "day1", rank: 2, total: 2 });
  });

  it.each([undefined, null, 0, -1, NaN, Infinity])(
    "excludes invalid sample counts from both weapon totals and the cohort (%s)",
    (sampleGames) => {
      const index = createCharacterPowerRankIndex({
        "10_1_1": daily(40, 20, 10),
        "10_1_2": { sampleGames, powerCurve: { killShareByDay: { day1: 100, day2: 100 } } },
      });
      expect([...index.keys()]).toEqual(["10_1_1"]);
      expect(index.get("10_1_1")?.[0]).toEqual({ phase: "day1", rank: 1, total: 1 });
    }
  );

  it("uses competition ranks for ties and per-phase denominators without treating missing as zero", () => {
    const data = normalizeCharacterLabData(
      10,
      {
        "10_1_1": daily(50, 0),
        "20_1_1": daily(50, null),
        "30_1_1": daily(0, 10),
        "40_1_1": daily(null, NaN),
      },
      {}
    );
    expect(data.builds[0].power.ranks?.slice(0, 2)).toEqual([
      { phase: "day1", rank: 1, total: 3 },
      { phase: "day2", rank: 2, total: 2 },
    ]);
    expect(
      normalizeCharacterLabData(
        30,
        {
          "10_1_1": daily(50, 0),
          "20_1_1": daily(50, null),
          "30_1_1": daily(0, 10),
        },
        {}
      ).builds[0].power.ranks?.[0].rank
    ).toBe(3);
  });

  it("ranks day/night pace separately and preserves a measured zero", () => {
    const data = normalizeCharacterLabData(
      10,
      {
        "10_1_1": { sampleGames: 10, powerCurve: { D1D: 0, D1N: 3 } },
        "20_1_1": { sampleGames: 10, powerCurve: { D1D: 1, D1N: 2 } },
        "30_1_1": daily(100, 100),
      },
      {}
    );
    expect(data.builds[0].power.ranks?.slice(0, 3)).toEqual([
      { phase: "D1D", rank: 2, total: 2 },
      { phase: "D1N", rank: 1, total: 2 },
      { phase: "D2D", rank: null, total: 0 },
    ]);
  });

  it("draws first place at the top, reports rank extrema and breaks the line at missing phases", () => {
    const build = normalizeCharacterLabData(10, { "10_1_1": daily(99.9, 80) }, {}).builds[0];
    build.power.ranks = [
      { phase: "day1", rank: 3, total: 3 },
      { phase: "day2", rank: 1, total: 3 },
      { phase: "day3", rank: null, total: 0 },
      { phase: "day4Plus", rank: 2, total: 3 },
    ];
    const html = render(build, 10);
    const text = html.replace(/<[^>]*>/g, "");
    expect(text).toContain("최고점 · 2일차 상위 33%");
    expect(text).toContain("최저점 · 1일차 상위 100%");
    expect(html).toContain("주류 빌드 상대 순위");
    expect(html).toContain("3개 주류 빌드 기준");
    expect(html).toContain("2일차: 상위 33% (#1 / 3)");
    expect(html).not.toMatch(/<details|<summary|전체 캐릭터·무기·특성 빌드/);
    expect(html).not.toContain("99.9");
    const markers = [...html.matchAll(/<circle[^>]*cy="([\d.]+)"[^>]*r="[45]"/g)];
    expect(markers.map((match) => Number(match[1]))).toEqual([144, 44, 94]);
    expect(html.match(/<circle[^>]*r="10"/g)).toHaveLength(1);
    const line = html.match(/<path d="([^"]+)"[^>]*vector-effect="non-scaling-stroke"/)!;
    expect(line[1].match(/M/g)).toHaveLength(2);
    expect(line[1].match(/L/g)).toHaveLength(1);
    // Only the adjacent measured phases have an area; the missing day is not bridged.
    const area = html.match(/<path d="([^"]+)" fill="url\(#[^"]+\)"/)!;
    expect(area[1].match(/M/g)).toHaveLength(1);
    expect(area[1]).not.toContain("M100,");
    expect(html.match(/stroke-dasharray="4 4"/g)).toHaveLength(3);
    expect(text).toContain("상위 1%");
    expect(text).toContain("상위 50%");
    expect(text).toContain("하위 100%");
  });

  it("uses each phase's cohort for its percentile and labels both percentile boundaries", () => {
    const build = normalizeCharacterLabData(10, { "10_1_1": daily(40, 20) }, {}).builds[0];
    build.power.ranks = [
      { phase: "day1", rank: 1, total: 250 },
      { phase: "day2", rank: 12, total: 150 },
      { phase: "day3", rank: null, total: 0 },
      { phase: "day4Plus", rank: 150, total: 150 },
    ];

    const html = render(build, 10);
    expect(html).toContain("1일차 상위 1%");
    expect(html).toContain("4일차+ 상위 100%");
    expect(
      [...html.matchAll(/text-anchor="middle">(\d+%)<\/text>/g)].map((match) => match[1])
    ).toEqual(["1%", "8%", "100%"]);
    expect(html.match(/<desc[^>]*>([^<]+)<\/desc>/)?.[1]).toBe(
      "1일차: 상위 1% (#1 / 250), 2일차: 상위 8% (#12 / 150), 3일차: —, 4일차+: 상위 100% (#150 / 150)"
    );
  });

  it("shows the original rank and percentile on hover and keyboard focus", () => {
    const build = normalizeCharacterLabData(10, { "10_1_1": daily(40, 20) }, {}).builds[0];
    build.power.ranks = [
      { phase: "day1", rank: 12, total: 150 },
      { phase: "day2", rank: 111, total: 150 },
      { phase: "day3", rank: null, total: 0 },
    ];
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    try {
      React.act(() => root.render(powerCurve(build, 10)));
      const buttons = container.querySelectorAll("button");
      const [first, second] = buttons;
      const tooltip = () => container.querySelector('[role="tooltip"]');
      expect(buttons).toHaveLength(2);
      expect(tooltip()).toBeNull();

      React.act(() => first.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
      expect(tooltip()?.textContent).toBe("상위 8% (#12 / 150)");
      React.act(() => first.dispatchEvent(new MouseEvent("mouseout", { bubbles: true })));
      expect(tooltip()).toBeNull();

      React.act(() => second.focus());
      expect(tooltip()?.textContent).toBe("상위 74% (#111 / 150)");
      expect(second.getAttribute("aria-describedby")).toBe(tooltip()?.id);
      React.act(() => second.blur());
      expect(tooltip()).toBeNull();
    } finally {
      React.act(() => root.unmount());
      container.remove();
      vi.unstubAllGlobals();
    }
  });

  it.each([undefined, null, 0, -1, 9.99, NaN, Infinity, 101])(
    "omits the whole section when build pick rate is missing, invalid or below 10%% (%s)",
    (pickRate) => {
      const build = normalizeCharacterLabData(10, { "10_1_1": daily(40, 20) }, {}).builds[0];
      expect(render(build, pickRate)).toBe("");
    }
  );

  it.each([undefined, null, 0, -1, 9, NaN, Infinity])(
    "omits the whole section when samples are missing, invalid or below 10 (%s)",
    (sampleGames) => {
      const build = normalizeCharacterLabData(10, { "10_1_1": daily(40, 20) }, {}).builds[0];
      expect(render({ ...build, sampleGames } as CharacterLabBuild, 100)).toBe("");
    }
  );

  it("omits sampled, popular builds without any available rank", () => {
    const build = normalizeCharacterLabData(10, { "10_1_1": daily(40, 20) }, {}).builds[0];
    build.power.ranks = [];
    expect(render(build, 100)).toBe("");
    build.power.ranks = [{ phase: "day1", rank: null, total: 0 }];
    expect(render(build, 100)).toBe("");
    build.power.ranks = [{ phase: "day1", rank: 1, total: 0 }];
    expect(render(build, 100)).toBe("");
  });

  it("renders a compact day/night chart at the sample and pick-rate thresholds", () => {
    const build = normalizeCharacterLabData(
      10,
      { "10_1_1": { sampleGames: 10, powerCurve: { D1D: 0, D1N: 2 } } },
      {}
    ).builds[0];
    const html = render(build, 10);
    expect(html).toContain('data-analysis-section="power"');
    expect(html).toContain('viewBox="0 0 100 196"');
    expect(html).not.toContain('data-daily="true"');
    expect(html).toContain('height="196"');
    expect(html).not.toMatch(/NaN|Infinity/);
  });

  it("handles singleton cohorts, equal ranks and missing data without fabricated lows", () => {
    const build = normalizeCharacterLabData(10, { "10_1_1": daily(0, 20) }, {}).builds[0];
    const html = render(build, 10);
    expect(html).toContain("상위 100% (#1 / 1)");
    expect(html).not.toContain("최저점");
    expect(html).not.toMatch(/NaN|Infinity/);
    expect(render(null, 100)).toBe("");
    build.power.ranks = undefined;
    expect(render(build, 10)).toBe("");
  });

  it("scopes each gradient to its chart when multiple cards render together", () => {
    const build = normalizeCharacterLabData(10, { "10_1_1": daily(40, 20) }, {}).builds[0];
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
        <PowerCurve build={build} pickRate={10} />
        <PowerCurve build={build} pickRate={10} />
      </NextIntlClientProvider>
    );
    const ids = [...html.matchAll(/<linearGradient id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(html).toContain(`fill="url(#${id})"`);
    expect(html).toContain('stop-opacity="0.22"');
    expect(html).toContain('stop-opacity="0"');
  });
});
