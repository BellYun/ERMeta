import { NextIntlClientProvider } from "next-intl";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import en from "@/../messages/en.json";
import ja from "@/../messages/ja.json";
import ko from "@/../messages/ko.json";
import zhHans from "@/../messages/zh-Hans.json";
import zhHant from "@/../messages/zh-Hant.json";
import { TraitTreeMatrix } from "@/features/character/components/CharacterTraitBuildAnalyzer";
import type { TraitMainGroup, TraitSubOption } from "@/features/character/lib/traitBuildStats";
import {
  TRAIT_CORES,
  TRAIT_SUBS_SLOT1,
  TRAIT_SUBS_SLOT2,
} from "@/features/character/lib/traitCodes";

function option(code: number | null, pickRate: number): TraitSubOption {
  return { code, pickRate, totalGames: pickRate * 10, winRate: pickRate > 0 ? 14.7 : 0 };
}

function fixture(): TraitMainGroup {
  return {
    mainGroup: "havoc",
    totalGames: 1000,
    groupPickRate: 100,
    groupWinRate: 14.7,
    mainCoreOptions: [option(7000201, 0), option(7000401, 5.9), option(7000701, 94.1)],
    sub1Options: [option(7010501, 4.1), option(7010901, 0), option(7011501, 95.9)],
    sub2Options: [option(7011201, 21), option(7011101, 79), option(7011401, 0)],
    secondaries: [
      {
        secGroup: "chaos",
        totalGames: 0,
        pickRate: 0,
        winRate: 0,
        optionTrait1Options: [],
        optionTrait2Options: [],
      },
      {
        secGroup: "support",
        totalGames: 300,
        pickRate: 30,
        winRate: 15,
        optionTrait1Options: [option(7210101, 100)],
        optionTrait2Options: [option(7211101, 100)],
      },
      {
        secGroup: "fortification",
        totalGames: 700,
        pickRate: 70,
        winRate: 14.6,
        optionTrait1Options: [option(7110101, 10), option(7111101, 90), option(7110701, 0)],
        optionTrait2Options: [option(7110401, 0), option(7111201, 100)],
      },
    ],
  };
}

function render(group = fixture(), locale = "ko", messages = ko) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Seoul">
      <TraitTreeMatrix group={group} traitNames={{ 7000701: "취약" }} />
    </NextIntlClientProvider>
  );
}

function runes(html: string) {
  return [...html.matchAll(/<li\b[^>]*data-trait-code="(\d+)"[^>]*>/g)];
}

describe("trait tree matrix", () => {
  it("preserves all five in-game four-column rows without mutating snapshot data", () => {
    const group = fixture();
    const before = structuredClone(group);
    const html = render(group);
    const rows = [...html.matchAll(/<ul\b[^>]*>(.*?)<\/ul>/g)].map((row) =>
      runes(row[1]).map((rune) => Number(rune[1]))
    );
    expect(rows).toEqual([
      [7000201, 7000401, 7000601, 7000701],
      [7010501, 7010901, 7011001, 7011501],
      [7011101, 7011201, 7011301, 7011401],
      [7110101, 7111001, 7110701, 7111101],
      [7110401, 7110601, 7110201, 7111201],
    ]);
    expect(group).toEqual(before);
  });

  it("defaults to the most picked secondary and renders only its two rows", () => {
    const html = render();
    const tabs = [...html.matchAll(/<button\b[^>]*role="tab"[^>]*>/g)];
    expect(tabs.map((tab) => tab[0].match(/data-family="([^"]+)"/)?.[1])).toEqual([
      "fortification",
      "support",
      "chaos",
    ]);
    expect(tabs[0][0]).toContain('aria-selected="true"');
    expect(tabs[0][0]).toContain('tabindex="0"');
    for (const tab of tabs.slice(1)) {
      expect(tab[0]).toContain('aria-selected="false"');
      expect(tab[0]).toContain('tabindex="-1"');
    }
    expect(html.match(/role="tabpanel"/g)).toHaveLength(1);
    expect(html).not.toContain('data-trait-code="7210101"');
    expect(html).toContain('data-trait-code="7111101"');
    expect(html).toContain("픽 70.0%");
    expect(html).toContain("승 14.6%");
    expect(html).toContain("700판");
  });

  it("compares all secondary families in pick order and omits win rate for zero games", () => {
    const secondaryPanel = render().match(/role="tabpanel"[^>]*>(.*?)<\/section>/)![1];
    const overview = secondaryPanel.match(/data-slot="overview"[^>]*>(.*?)data-slot="slot1"/)?.[1];
    expect(overview).toBeDefined();
    const rows = [...overview!.matchAll(/(<div\b[^>]*data-family="([^"]+)"[^>]*>)(.*?)<\/div>/g)];
    expect(rows.map(([, , family]) => family)).toEqual(["fortification", "support", "chaos"]);

    const [fortification, support, chaos] = rows;
    expect(fortification[1]).toContain('data-selected="true"');
    expect(fortification[3]).toContain(">저항</span>");
    expect(fortification[3]).toContain('style="width:70%"');
    expect(fortification[3]).toContain(">70.0%</span>");
    expect(fortification[3]).toContain(">승 14.6%</span>");
    expect(support[1]).not.toContain("data-selected");
    expect(support[3]).toContain(">지원</span>");
    expect(support[3]).toContain(">30.0%</span>");
    expect(support[3]).toContain(">승 15.0%</span>");
    expect(chaos[1]).not.toContain("data-selected");
    expect(chaos[1]).toContain('data-empty="true"');
    expect(chaos[3]).toContain(">혼돈</span>");
    expect(chaos[3]).toContain(">0.0%</span>");
    expect(chaos[3]).not.toMatch(/승 |NaN|Infinity/);
    expect(overview).not.toContain("data-trait-code");
  });

  it("emphasizes each row's leader and exposes its win rate", () => {
    const html = render();
    const featured = runes(html).filter((rune) => rune[0].includes('data-featured="true"'));
    expect(featured.map((rune) => Number(rune[1]))).toEqual([
      7000701, 7011501, 7011101, 7111101, 7111201,
    ]);
    expect(html).toMatch(/alt="취약"[^>]*width="40"[^>]*height="40"/);
    expect(html).toMatch(/alt="저항"[^>]*width="36"[^>]*height="36"/);
    expect(html).toContain("픽 94.1%");
    expect(html).toContain("승 14.7%");
    expect(html).toContain("1,000판");
  });

  it("shows non-recommended rune statistics while preserving muted markers and icon sizes", () => {
    const html = render();
    const muted = runes(html).filter((rune) => rune[0].includes('data-muted="true"'));
    expect(muted.map((rune) => Number(rune[1]))).toEqual([
      7000201, 7000401, 7000601, 7010501, 7010901, 7011001, 7011201, 7011301, 7011401, 7110101,
      7111001, 7110701, 7110401, 7110601, 7110201,
    ]);
    expect(html.match(/width="40"[^>]*height="40"/g)).toHaveLength(4);
    expect(html.match(/width="36"[^>]*height="36"/g)).toHaveLength(16);
    const visibleText = new Map(
      [...html.matchAll(/<li\b[^>]*data-trait-code="(\d+)"[^>]*>(.*?)<\/li>/g)].map((rune) => [
        rune[1],
        rune[2].replace(/<[^>]*>/g, ""),
      ])
    );
    for (const [code, pickRate] of [
      [7000401, 5.9],
      [7010501, 4.1],
      [7011201, 21],
      [7110101, 10],
    ]) {
      expect(visibleText.get(String(code))).toContain(`픽 ${pickRate.toFixed(1)}%`);
      expect(visibleText.get(String(code))).toContain("승 14.7%");
    }
    for (const code of [7000201, 7000601]) {
      expect(visibleText.get(String(code))).toContain("픽 0.0%");
      expect(visibleText.get(String(code))).not.toContain("승 ");
    }
  });

  it("does not promote an unused rune or render null codes", () => {
    const group = fixture();
    group.mainCoreOptions = [
      option(null, 100),
      option(9999999, 100),
      option(7100101, 100),
      option(7000201, 0),
      option(7000401, 0),
    ];
    const coreRow = render(group).match(/<ul\b[^>]*>(.*?)<\/ul>/)![1];
    expect(runes(coreRow).map((rune) => Number(rune[1]))).toEqual(TRAIT_CORES.havoc);
    expect(coreRow).not.toContain('data-featured="true"');
    expect(coreRow).not.toMatch(/data-trait-code="(?:null|9999999|7100101)"/);
  });

  it("highlights a low-share leader when it is the most popular recorded choice", () => {
    const group = fixture();
    group.sub1Options = [option(7010501, 1), option(7010901, 2)];
    const leader = runes(render(group)).find((rune) => rune[1] === "7010901")![0];
    expect(leader).toContain('data-featured="true"');
    expect(leader).not.toContain('data-muted="true"');
  });

  it("keeps every family's official columns even when snapshot options arrive in reverse order", () => {
    for (const family of ["havoc", "fortification", "support", "chaos"] as const) {
      const group = fixture();
      group.mainGroup = family;
      group.mainCoreOptions = [...TRAIT_CORES[family]].reverse().map((code) => option(code, 25));
      group.sub1Options = [...TRAIT_SUBS_SLOT1[family]].reverse().map((code) => option(code, 25));
      group.sub2Options = [...TRAIT_SUBS_SLOT2[family]].reverse().map((code) => option(code, 25));
      group.secondaries = [
        {
          secGroup: family,
          totalGames: 100,
          pickRate: 100,
          winRate: 15,
          optionTrait1Options: [...group.sub1Options],
          optionTrait2Options: [...group.sub2Options],
        },
      ];
      const html = render(group);
      const rows = [...html.matchAll(/<ul\b[^>]*>(.*?)<\/ul>/g)].map((row) =>
        runes(row[1]).map((rune) => Number(rune[1]))
      );
      expect(rows).toEqual([
        TRAIT_CORES[family],
        TRAIT_SUBS_SLOT1[family],
        TRAIT_SUBS_SLOT2[family],
        TRAIT_SUBS_SLOT1[family],
        TRAIT_SUBS_SLOT2[family],
      ]);
      const featured = runes(html).filter((rune) => rune[0].includes('data-featured="true"'));
      expect(featured.map((rune) => Number(rune[1]))).toEqual(rows.map((row) => row[0]));
    }
  });

  it("uses family symbols without repeating the selected secondary identity below its tabs", () => {
    const html = render();
    const tabs = [...html.matchAll(/<button\b[^>]*role="tab"[^>]*>(.*?)<\/button>/g)];
    for (const tab of tabs) {
      const family = tab[0].match(/data-family="([^"]+)"/)![1];
      expect(tab[1]).toContain(`src="/images/traits/${family}.webp"`);
      expect(tab[1]).toMatch(/alt=""[^>]*aria-hidden="true"/);
    }
    // The primary identity and three secondary tabs each have a symbol.
    const symbols = [...html.matchAll(/<img\b[^>]*src="\/images\/traits\/([^"]+)\.webp"[^>]*>/g)];
    expect(symbols.map((symbol) => symbol[1])).toEqual([
      "havoc",
      "fortification",
      "support",
      "chaos",
    ]);
    const secondaryPanel = html.match(/role="tabpanel"[^>]*>(.*?)<\/section>/)![1];
    expect(secondaryPanel).not.toContain("/images/traits/");
    expect(secondaryPanel).not.toContain("<strong>");
    expect(secondaryPanel).toContain("700판");
  });

  it("retains all eight inactive secondary slots when a family has no observations", () => {
    const group = fixture();
    group.secondaries = [group.secondaries[0]];
    const html = render(group);
    const rows = [...html.matchAll(/<ul\b[^>]*>(.*?)<\/ul>/g)].slice(3);
    expect(rows.map((row) => runes(row[1]).map((rune) => Number(rune[1])))).toEqual([
      TRAIT_SUBS_SLOT1.chaos,
      TRAIT_SUBS_SLOT2.chaos,
    ]);
    for (const row of rows) {
      expect(row[1]).not.toContain('data-featured="true"');
      expect(row[1].match(/data-muted="true"/g)).toHaveLength(4);
      const visibleText = row[1].replace(/<[^>]*>/g, "");
      expect(visibleText.match(/픽 0\.0%/g)).toHaveLength(4);
      expect(visibleText).not.toContain("승 ");
    }
    expect(html).not.toMatch(/NaN|Infinity/);
  });

  it("handles missing secondary families and empty rune slots explicitly", () => {
    const group = fixture();
    group.secondaries = [];
    group.sub1Options = [];
    const html = render(group);
    expect(html).not.toContain('role="tablist"');
    expect(html).toContain(ko.characterTraitBuild.empty.cell);
    expect(html).toContain(ko.characterTraitBuild.labels.primary);
    expect(html).toContain(ko.characterTraitBuild.labels.secondary);
    expect(html).not.toMatch(/NaN|Infinity/);
    const sub1Row = [...html.matchAll(/<ul\b[^>]*>(.*?)<\/ul>/g)][1][1];
    expect(runes(sub1Row).map((rune) => Number(rune[1]))).toEqual(TRAIT_SUBS_SLOT1.havoc);
    expect(sub1Row).not.toContain('data-featured="true"');
  });

  it("handles an unknown family without requesting a nonexistent symbol", () => {
    const group = fixture();
    group.mainGroup = "unknown";
    group.secondaries = [];
    const html = render(group);
    expect(html).not.toContain("/images/traits/unknown.webp");
    expect(html).toContain(ko.characterTraitBuild.empty.cell);
    expect(runes(html)).toHaveLength(0);
  });

  it("uses translated tree and row labels for every supported locale", () => {
    for (const [locale, messages] of Object.entries({
      ko,
      en,
      ja,
      "zh-Hans": zhHans,
      "zh-Hant": zhHant,
    })) {
      const html = render(fixture(), locale, messages);
      expect(html).toContain(messages.characterTraitBuild.labels.primary);
      expect(html).toContain(messages.characterTraitBuild.labels.slot1);
      expect(html).toContain(messages.characterTraitBuild.labels.slot2);
      expect(html).toContain(`>${messages.characterTraitBuild.labels.secondaryOverview}</h4>`);
      expect(html).not.toContain("characterTraitBuild.labels.");
    }
  });
});
