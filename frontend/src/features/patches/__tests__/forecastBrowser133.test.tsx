// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ForecastBrowser } from "@/features/patches/components/ForecastBrowser";
import { getForecastAnalysis, getForecastCopy, type ForecastRow } from "@/features/patches/lib/forecastAnalysis";

it("38개 조합을 한 목록에 표시하고 필터·검색·정렬을 전체 결과에 적용한다", async () => {
  const copy = await getForecastCopy("ko");
  const { rows } = getForecastAnalysis("ko", copy);
  const container = document.createElement("div");
  const root = createRoot(container);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const scores = {
    patchOrder: (row: ForecastRow) => -row.patchOrder,
    deltaRP: (row: ForecastRow) => row.delta.deltaAverageRP,
    deltaWin: (row: ForecastRow) => row.delta.deltaWinRate,
    deltaMeta: (row: ForecastRow) => row.delta.deltaMetaScore,
    tier: (row: ForecastRow) => "DCBAS".indexOf(row.tierMid),
  };
  function expectRows(expected: ForecastRow[], score = scores.patchOrder) {
    const ordered = [...expected].sort(
      (a, b) => score(b) - score(a) || b.expected.metaScore - a.expected.metaScore
    );
    const headings = Array.from(container.querySelectorAll("article h2"), (h) => h.textContent);
    expect(headings).toEqual(ordered.map((row) => row.name + " " + row.weapon));
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      `${copy.results} · ${expected.length}`
    );
  }
  const click = (label: string) => {
    const button = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === label
    )!;
    act(() => button.click());
  };
  try {
    act(() => root.render(<ForecastBrowser rows={rows} copy={copy} locale="ko" />));
    expect(container.querySelectorAll("article")).toHaveLength(38);
    expect(container.querySelectorAll("blockquote")).toHaveLength(38);
    expectRows(rows);
    click(copy.up);
    expectRows(rows.filter((row) => row.movement > 0));
    click(copy.down);
    expectRows(rows.filter((row) => row.movement < 0));
    click(copy.all);
    expectRows(rows);

    const select = container.querySelector("select")!;
    for (const [sort, score] of Object.entries(scores)) {
      act(() => {
        select.value = sort;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
      expectRows(rows, score);
    }

    const input = container.querySelector("input")!;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    function search(value: string) {
      act(() => {
        setValue.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
    search("나딘 석궁");
    expectRows(
      rows.filter((row) => row.name === "나딘" && row.weapon === "석궁"),
      scores.tier
    );
    expect(container.querySelector("blockquote")?.textContent).toContain("석궁 나딘");
    search("no-match");
    expectRows([]);
    expect(container.textContent).toContain(copy.empty);
    search("");
    expectRows(rows, scores.tier);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
}, 15_000);
