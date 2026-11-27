import { NextIntlClientProvider } from "next-intl";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import en from "@/../messages/en.json";
import ja from "@/../messages/ja.json";
import ko from "@/../messages/ko.json";
import zhHans from "@/../messages/zh-Hans.json";
import zhHant from "@/../messages/zh-Hant.json";
import type { CharacterSkillBuildResult } from "@/app/api/builds/skills/route";
import {
  MatchupSplitPanel,
  OverviewMetrics,
  ResilienceAnalysis,
} from "@/components/features/character-analysis/BuildAnalysisPanels";
import {
  BuildPresetTabs,
  getVisibleTraitPresets,
} from "@/components/features/character-analysis/BuildPresetTabs";
import { BuildRecommendationDetails } from "@/components/features/character-analysis/BuildRecommendationSummary";
import { QuickRecommendationSummary } from "@/components/features/character-analysis/CharacterAnalysisClient";
import { CharacterHeader } from "@/components/features/character-analysis/CharacterHeader";
import {
  PreGameSkillMatrix,
  TacticalSkillRecommendation,
  winRateTone,
} from "@/components/features/character-analysis/PreGameSkillMatrix";
import {
  normalizeCharacterLabData,
  type CharacterLabBuild,
  type CharacterResilience,
  type TacticalSkillItem,
} from "@/lib/characterAnalysisData";
import type { CharacterStatsResponse } from "@/lib/characterStats";

vi.mock("@/components/L10nProvider", () => ({
  useL10n: () => ({
    l10n: new Map([
      ["Character/Name/10", "현우"],
      ["Trait/Name/7100201", "불괴"],
      ["Trait/Name/7200301", "치유 드론"],
    ]),
  }),
  useL10nNamespace: () => ({
    l10n: new Map([
      ["Skill/Group/Name/4000000", "<color=#fff>블링크</color>"],
      ["Skill/Group/Name/4103000", "초월"],
      ["TacticalSkillSet/Code/Name/110", "전술 스킬 세트"],
    ]),
  }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

function render(content: React.ReactNode) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
      {content}
    </NextIntlClientProvider>
  );
}

const skills: CharacterSkillBuildResult = {
  skillOrders: [
    {
      // D investments are interleaved with the 1–15 character level investments.
      skills: [
        1010200, 1010300, 1010400, 1010300, 1010100, 1010500, 1010300, 3001000, 1010300, 1010100,
        1010300, 1010500, 3001000, 1010200, 1010200, 1010200, 1010200, 3001000, 1010500,
      ],
      totalGames: 170,
      pickRate: 71.2,
      winRate: 52.5,
      averageRP: 5.1,
    },
  ],
  tacticalSkills: [
    { code: 4000000, totalGames: 170, pickRate: 72, winRate: 54, averageRank: 3, averageRP: 5 },
  ],
};

const weaponTacticalSkills: TacticalSkillItem[] = [
  { code: 70, games: 60, pickRate: 60, winRate: 9, maxLevel: 1 },
  { code: 30, games: 40, pickRate: 40, winRate: 10, maxLevel: 3 },
];

const matchupBuild = {
  counters: [
    {
      characterNum: 1,
      characterName: "",
      advantageDelta: -16.9,
      games: 170,
      winRate: 33.1,
      summary: null,
    },
  ],
  prey: [
    {
      characterNum: 2,
      characterName: "",
      advantageDelta: 21.1,
      games: null,
      winRate: null,
      summary: null,
    },
  ],
} as CharacterLabBuild;

describe("pre-game cheat sheet", () => {
  it("renders trait presets with selected state, weapon-wide share, win rate and keyboard entry", () => {
    const html = render(
      <BuildPresetTabs
        builds={
          [
            { buildKey: "10_1_7100201", traitCode: 7100201, traitName: "불괴", sampleGames: 80 },
            {
              buildKey: "10_1_7200301",
              traitCode: 7200301,
              traitName: "치유 드론",
              sampleGames: 20,
            },
          ] as CharacterLabBuild[]
        }
        selectedTrait={7200301}
        onSelect={() => {}}
        stats={[
          { mainCore: 7100201, totalGames: 80, pickRate: 80, winRate: 12.6 },
          { mainCore: 7200301, totalGames: 20, pickRate: 20, winRate: 0 },
        ]}
        status="ready"
      />
    );
    expect(html).toContain(
      `role="radiogroup" aria-label="${ko.characterRebuild.coreTraitAria}"`
    );
    expect(html.match(/role="radio"/g)).toHaveLength(2);
    expect(html.match(/aria-checked="true" tabindex="0"/g)).toHaveLength(1);
    expect(html).toContain('data-state="success"');
    expect(html).toContain("80.0%");
    expect(html).toContain("12.6%");
    expect(html).toContain("20.0%");
    expect(html).toContain("0.0%");
  });

  it("renders snapshot-only presets in pick-rate order with the most popular selected", () => {
    const html = render(
      <BuildPresetTabs
        builds={[]}
        selectedTrait={null}
        onSelect={() => {}}
        stats={[
          { mainCore: 7000201, totalGames: 40, pickRate: 4, winRate: 20 },
          { mainCore: 7200301, totalGames: 277, pickRate: 27.7, winRate: 15.1 },
          { mainCore: 7100201, totalGames: 683, pickRate: 68.3, winRate: 11.9 },
        ]}
        status="ready"
      />
    );
    expect(html.match(/role="radio"/g)).toHaveLength(2);
    const buttons = html.match(/<button[^]*?<\/button>/g)!;
    expect(buttons[0]).toContain("불괴");
    expect(buttons[0]).toContain('aria-checked="true" tabindex="0"');
    expect(buttons[0]).toContain("68.3%");
    expect(buttons[0]).toContain("11.9%");
    expect(buttons[1]).toContain("치유 드론");
    expect(buttons[1]).toContain('aria-checked="false" tabindex="-1"');
    expect(buttons[1]).toContain("27.7%");
    expect(buttons[1]).toContain("15.1%");
  });

  it("includes all mainstream snapshots even when lab builds cover only a minority trait", () => {
    const builds = [
      { traitCode: 7000201, traitName: "취약", sampleGames: 999 },
    ] as CharacterLabBuild[];
    const stats = [
      { mainCore: 7000201, totalGames: 90, pickRate: 9, winRate: 50 },
      { mainCore: 7100201, totalGames: 500, pickRate: 50, winRate: 10 },
      { mainCore: 7200301, totalGames: 200, pickRate: 20, winRate: 20 },
      { mainCore: 7000401, totalGames: 110, pickRate: 11, winRate: 30 },
      { mainCore: 7000501, totalGames: 100, pickRate: 10, winRate: 40 },
    ];
    expect(getVisibleTraitPresets(builds, stats).map((preset) => preset.traitCode)).toEqual([
      7100201, 7200301, 7000401, 7000501,
    ]);
    expect(stats[0].mainCore).toBe(7000201);
    expect(getVisibleTraitPresets([], [stats[0]])[0].traitCode).toBe(7000201);
  });

  it("keeps preset failures selectable without inventing rates and labels equipment fallback", () => {
    const html = render(
      <BuildPresetTabs
        builds={
          [
            { buildKey: "10_1_7100201", traitCode: 7100201, traitName: "불괴", sampleGames: 80 },
          ] as CharacterLabBuild[]
        }
        selectedTrait={7100201}
        onSelect={() => {}}
        stats={null}
        status="error"
      />
    );
    expect(html).toContain(ko.characterRebuild.buildPresetsError);
    expect(html).not.toContain("0.0%");
    expect(html).not.toContain("disabled=");
    const fallback = render(
      <BuildRecommendationDetails
        recommendation={{ equipment: null, traits: null, equipmentFallback: true }}
        status="ready"
        section="equipment"
      />
    );
    expect(fallback).toContain(ko.characterRebuild.summary.equipmentFallback);
    for (const messages of [en, ja, zhHans, zhHant]) {
      expect(messages.characterRebuild.buildPresets).toBeTruthy();
      expect(messages.characterRebuild.buildPresetsError).toBeTruthy();
      expect(messages.characterRebuild.summary.equipmentFallback).toBeTruthy();
    }
  });

  it("maps 15 character levels to five skill rows, excluding weapon mastery investments", () => {
    const html = render(
      <PreGameSkillMatrix characterCode={10} bestWeapon={1} data={skills} status="ready" />
    );
    expect(html.match(/<td\b/g)).toHaveLength(75);
    expect(html.match(/data-learned="true"/g)).toHaveLength(15);
    for (let level = 1; level <= 15; level++) {
      expect(html.match(new RegExp(`data-level="${level}" data-learned="true"`, "g"))).toHaveLength(
        1
      );
    }
    const ultimate = html.match(/<tr><th scope="row">[^]*?>R<\/span><\/th>([^]*?)<\/tr>/)?.[1];
    expect(ultimate).toContain('data-level="6" data-learned="true"');
    expect(ultimate).toContain('data-level="11" data-learned="true"');
    expect(ultimate).not.toContain('data-level="12" data-learned="true"');
    expect(html).not.toContain('data-level="16"');
    expect(html).toContain("170판 표본");
    expect(html).toContain("W → Q → E");
    expect(html).toContain(ko.characterRebuild.cheatSheet.weaponSkillNote);
  });

  it("keeps sparse, loading, failed and empty skill data distinct", () => {
    const sparse = {
      skillOrders: [{ ...skills.skillOrders[0], skills: [1010200] }],
      tacticalSkills: [],
    };
    expect(
      render(
        <PreGameSkillMatrix characterCode={10} bestWeapon={1} data={sparse} status="ready" />
      ).match(/data-learned="true"/g)
    ).toHaveLength(1);
    for (const status of ["loading", "error", "ready"] as const) {
      const html = render(
        <PreGameSkillMatrix characterCode={10} bestWeapon={1} data={null} status={status} />
      );
      expect(html).not.toContain('data-learned="true"');
      expect(html).toContain(
        ko.characterRebuild.cheatSheet[
          status === "loading"
            ? "skillsLoading"
            : status === "error"
              ? "skillsError"
              : "skillsUnavailable"
        ]
      );
    }
  });

  it("renders the selected tactical skill with localized plain text and its actual rates", () => {
    const html = render(<TacticalSkillRecommendation data={skills} status="ready" />);
    expect(html).toContain("블링크");
    expect(html).toContain("72.0%");
    expect(html).toContain("54.0%");
    expect(html).not.toContain("color=#fff");
    const emptyHtml = render(<TacticalSkillRecommendation data={null} status="ready" />);
    expect(emptyHtml).toContain(ko.characterRebuild.cheatSheet.tacticalUnavailable);
    expect(emptyHtml).toContain("lucide-zap");
    expect(emptyHtml).not.toContain(ko.characterRebuild.cheatSheet.tacticalScope);
  });

  it("uses the selected core skill and all its own metrics ahead of both weapon sources", () => {
    const html = render(
      <TacticalSkillRecommendation
        data={skills}
        status="ready"
        coreTacticalSkills={[
          { code: 70, games: 26, pickRate: 86, winRate: 12.1, avgLevel: 1.3, maxLevel: 2 },
        ]}
        weaponTacticalSkills={weaponTacticalSkills}
      />
    );
    expect(html).toContain("<strong>초월</strong>");
    expect(html).toContain('src="/images/tactical-skills/4103000.webp"');
    for (const metric of ["86.0%", "12.1%", "레벨 2"]) expect(html).toContain(metric);
    for (const metric of ["72.0%", "54.0%", "60.0%", "레벨 1"]) expect(html).not.toContain(metric);
    expect(html).not.toContain(ko.characterRebuild.cheatSheet.tacticalScope);
    expect(html).not.toContain(ko.characterRebuild.cheatSheet.tacticalLevelUnavailable);
  });

  it("uses the selected build's tactical skill immediately when the core changes", () => {
    const { builds } = normalizeCharacterLabData(
      10,
      {
        "10_1_7100201": {
          sampleGames: 100,
          tacticalSkills: [{ code: 30, games: 95, pickRate: 95, winRate: 11.2, maxLevel: 3 }],
        },
        "10_1_7200301": {
          sampleGames: 50,
          tacticalSkills: [{ code: 70, games: 43, pickRate: 86, winRate: 12.1, avgLevel: 1.8 }],
        },
      },
      {}
    );

    const renderCore = (build: CharacterLabBuild) =>
      render(
        <QuickRecommendationSummary
          build={build}
          selectedTrait={build.traitCode}
          characterCode={10}
          patchVersion="13.2"
          tier="DIAMOND_PLUS"
          bestWeapon={1}
          unavailable=""
        />
      );
    const first = renderCore(builds[0]);
    const second = renderCore(builds[1]);

    for (const value of ["블링크", "95.0%", "11.2%", "레벨 3"]) expect(first).toContain(value);
    for (const value of ["초월", "86.0%", "12.1%", "레벨 2"]) expect(second).toContain(value);
    expect(second).not.toContain("95.0%");
    expect(second).not.toContain(ko.characterRebuild.cheatSheet.tacticalScope);
  });

  it.each([
    [skills, "블링크", "72.0%", "54.0%", "레벨 3"],
    [{ ...skills, tacticalSkills: [] }, "초월", "60.0%", "9.0%", "레벨 1"],
  ] as const)("labels weapon data when the selected core has no skills", (data, name, pick, win, level) => {
    const html = render(
      <TacticalSkillRecommendation
        data={data}
        status="ready"
        coreTacticalSkills={[]}
        weaponTacticalSkills={weaponTacticalSkills}
      />
    );
    for (const value of [name, pick, win, level]) expect(html).toContain(value);
    expect(html).toContain(ko.characterRebuild.cheatSheet.tacticalScope);
  });

  it.each([
    [30, "블링크", 4000000],
    [70, "초월", 4103000],
    [110, "전술 스킬 세트", 4107000],
  ])("renders the localized tactical skill name and group icon for %i", (code, name, groupCode) => {
    const data = { ...skills, tacticalSkills: [{ ...skills.tacticalSkills[0], code }] };
    const html = render(<TacticalSkillRecommendation data={data} status="ready" />);
    expect(html).toContain(`<strong>${name}</strong>`);
    expect(html).toContain(`src="/images/tactical-skills/${groupCode}.webp"`);
  });

  it("shows trait-set performance from that exact set, including zero wins", () => {
    const html = render(
      <BuildRecommendationDetails
        section="traits"
        status="ready"
        recommendation={{
          equipment: null,
          traits: [7100201, 7110101, 7110401, 7010501, 7011101],
          traitStats: { totalGames: 170, winRate: 0 },
        }}
      />
    );
    expect(html).toContain("170판 표본");
    expect(html).toContain('data-tone="negative">0.0%');
    expect(html.match(/data-core="true"/g)).toHaveLength(1);
    expect(html.match(/data-secondary="true"/g)).toHaveLength(2);
  });

  it("anchors the core trait beside the tactical skill and labels both two-trait branches", () => {
    const html = render(
      <BuildRecommendationDetails
        section="traits"
        status="ready"
        recommendation={{ equipment: null, traits: [7100201, 7110101, 7110401, 7010501, 7011101] }}
        tacticalSkill={<TacticalSkillRecommendation data={skills} status="ready" />}
      />
    );
    expect(html).toContain('width="48"');
    expect(html).toMatch(/<ul[^>]*aria-label="주특성"[^>]*>(?:[^]*?<li\b[^]*?<\/li>){2}<\/ul>/);
    expect(html).toMatch(/<ul[^>]*aria-label="부특성"[^>]*>(?:[^]*?<li\b[^]*?<\/li>){2}<\/ul>/);
    expect(html.indexOf('aria-label="추천 전술 스킬"')).toBeLessThan(
      html.indexOf('aria-label="주특성"')
    );
    expect(html).toContain("레벨 —");
    expect(html).toContain(ko.characterRebuild.cheatSheet.tacticalLevelUnavailable);
  });

  it("hides missing resilience grades while preserving measured zeros in populated cards", () => {
    expect(render(<ResilienceAnalysis data={null} />)).toBe("");
    expect(render(<ResilienceAnalysis data={{ grade: null } as CharacterResilience} />)).toBe("");
    const html = render(
      <ResilienceAnalysis
        data={{ grade: "B", escapeRate: 0, totalGames: 10, crisisGames: 0 } as CharacterResilience}
      />
    );
    expect(html).toContain(ko.characterRebuild.resilienceTitle);
    expect(html).toContain("0.0%");
    expect(html).not.toContain(ko.characterRebuild.resilienceUnavailable);
  });

  it("shows only the combat radar in overview and hides missing radar data", () => {
    expect(render(<OverviewMetrics build={null} />)).toBe("");
    const build = {
      winRate: 0,
      earlyDeathRate: 12.3,
      resilience: { grade: "S" },
      radar: {
        skillFirepower: 60,
        basicAttackDPS: 70,
        ccContribution: 50,
        visionControl: 40,
        killDecisiveness: 80,
        survivability: 90,
      },
    } as CharacterLabBuild;
    expect(render(<OverviewMetrics build={{ ...build, radar: null }} />)).toBe("");
    const html = render(<OverviewMetrics build={build} />);
    expect(html).toContain(ko.characterRebuild.radar.title);
    for (const label of Object.values(ko.characterRebuild.radar)) {
      expect(html).toContain(label);
    }
    expect(html.match(/<text\b/g)).toHaveLength(6);
    expect(html).not.toContain("<dl");
    expect(html).not.toContain(ko.characterRebuild.resilience);
  });

  it("shows both counter directions above tabs with samples, signed deltas and missing values", () => {
    const html = render(<MatchupSplitPanel build={matchupBuild} />);
    expect(html).toContain("상대하기 어려움");
    expect(html).toContain("상대하기 쉬움");
    expect(html).toContain('width="32"');
    expect(html).toContain("170 게임");
    expect(html).toContain("33.1%");
    expect(html).toContain("-16.9%p");
    expect(html).toContain("+21.1%p");
    expect(html).not.toContain("0.0%");
    expect(html).toContain('href="/character/1"');
    expect(html).toContain('href="/character/2"');
    expect(
      render(<MatchupSplitPanel build={null} />).match(
        new RegExp(ko.characterRebuild.matchupsUnavailable, "g")
      )
    ).toHaveLength(2);
  });

  it("keeps the hero KPIs in one strip and preserves zero RP and elimination rate", () => {
    const stat = { totalGames: 170, winRate: 53.1, pickRate: 8.4, averageRP: 0 };
    const html = render(
      <CharacterHeader
        selectedCode={10}
        selectedTier="DIAMOND_PLUS"
        setSelectedTier={() => {}}
        patches={["12.1"]}
        selectedPatch="12.1"
        setSelectedPatch={() => {}}
        selectedWeapon={1}
        stats={{ ...stat, weapons: [{ ...stat, bestWeapon: 1 }] } as CharacterStatsResponse}
        charTier="S"
        currentPatch="12.1"
        earlyDeathRate={0}
        loading={false}
      />
    );
    expect(html.match(/<dt>/g)).toHaveLength(4);
    expect(html).toContain('data-tone="positive">53.1%');
    for (const value of ["8.4%", "+0.0", "0.0%", "평균 RP", "사출률"])
      expect(html).toContain(value);
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)).toHaveLength(2);
    expect(html).toContain('src="/images/tiers/diamond.webp"');
    expect(html).toContain('src="/images/tiers/meteorite.webp"');
    expect(html).not.toContain("미스릴+");
  });

  it.each([
    [null, undefined],
    [0, "negative"],
    [48.9, "negative"],
    [49, "neutral"],
    [51, "neutral"],
    [52, "neutral"],
    [52.1, "positive"],
  ] as const)("uses the requested win-rate threshold for %s", (rate, tone) => {
    expect(winRateTone(rate)).toBe(tone);
  });

  it("provides every cheat-sheet translation in all five supported locales", () => {
    const keys = Object.keys(ko.characterRebuild.cheatSheet).sort();
    for (const messages of [en, ja, zhHans, zhHant])
      expect(Object.keys(messages.characterRebuild.cheatSheet).sort()).toEqual(keys);
  });
});
