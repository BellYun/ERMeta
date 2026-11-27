import { PassThrough } from "node:stream";
import { NextIntlClientProvider } from "next-intl";
import * as React from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ko from "@/../messages/ko.json";
import { BuildRecommendationDetails } from "@/components/features/character-analysis/BuildRecommendationSummary";
import {
  CharacterAnalysisClient,
  QuickRecommendationSummary,
} from "@/components/features/character-analysis/CharacterAnalysisClient";
import { normalizeCharacterLabData } from "@/lib/characterAnalysisData";
import type { BuildRecommendation } from "@/lib/characterBuildSnapshot";
import type { CharacterStatsResponse } from "@/lib/characterStats";

vi.mock("@/data/season-stats-snapshot.json", () => ({
  default: { version: "795a37f70283c759", statsPatches: ["12.7"] },
}));

vi.mock("@/components/L10nProvider", () => ({
  useL10n: () => ({
    l10n: new Map([
      ["Trait/Name/7100201", "불괴"],
      ["Trait/Name/7200301", "치유 드론"],
    ]),
  }),
  useL10nNamespace: () => ({ l10n: new Map([["Item/Name/110412", "지역화된 장갑"]]) }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

vi.mock("@/components/features/character-analysis/BuildPresetTabs", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/components/features/character-analysis/BuildPresetTabs")
  >()),
  useTraitPresetStats: ({
    characterCode,
    patchVersion,
    tier,
    bestWeapon,
  }: {
    characterCode: number;
    patchVersion: string;
    tier: string;
    bestWeapon: number;
  }) => ({
    scope: `${characterCode}:${patchVersion}:${tier}:${bestWeapon}`,
    status: "ready",
    stats: [
      { mainCore: 7100201, totalGames: 277, pickRate: 27.7, winRate: 11.9 },
      { mainCore: 7200301, totalGames: 683, pickRate: 68.3, winRate: 15.1 },
    ],
  }),
}));

vi.mock("@/components/features/character-analysis/PatchComparisonTab", () => ({
  PatchComparisonTab: ({ chartData, patchVersions }: {
    chartData: { patch: string }[];
    patchVersions: string[];
  }) => (
    <div
      data-comparison-patches={chartData.map((row) => row.patch).join(",")}
      data-comparison-versions={patchVersions.join(",")}
    />
  ),
}));

const recommendation: BuildRecommendation = {
  traits: [7100201, 7110101, 7110401, 7010501, 7011101],
  equipment: {
    mainCore: 7100201,
    weapon: 110412,
    chest: 202407,
    head: 201403,
    arm: 203404,
    leg: 204405,
    totalGames: 100,
    pickRate: 38.5,
    winRate: 0,
    averageRank: 4.25,
    averageRP: -12.3,
  },
};

function render(content: React.ReactNode) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
      {content}
    </NextIntlClientProvider>
  );
}

function renderWithLazyContent(content: React.ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    const output = new PassThrough();
    let html = "";
    output.on("data", (chunk) => {
      html += chunk.toString();
    });
    output.on("end", () => resolve(html));
    output.on("error", reject);
    const stream = renderToPipeableStream(
      <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
        {content}
      </NextIntlClientProvider>,
      { onAllReady: () => stream.pipe(output), onError: reject }
    );
  });
}

describe("rich recommendation summaries", () => {
  it.each([
    ["12.7", "11.7", "11.7,12.7"],
    ["12.7", "11.6", "12.7"],
    ["12.1", "11.1", "12.1"],
    ["12.1", "12.7", "12.1,12.7"],
    ["13.2", "12.7", "12.7,13.2"],
  ])(
    "limits comparison data for %s and %s to the public season window",
    async (currentPatch, otherPatch, expectedPatches) => {
      const stat = { totalGames: 1000, winRate: 14.1, pickRate: 8, averageRP: 5 };
      const stats = { ...stat, weapons: [{ ...stat, bestWeapon: 1 }] } as CharacterStatsResponse;
      const html = await renderWithLazyContent(
        <CharacterAnalysisClient
          code={10}
          initialPatches={[currentPatch, otherPatch]}
          initialStats={stats}
          initialPrevStats={stats}
        />
      );
      expect(html).toContain(`data-comparison-patches="${expectedPatches}"`);
    }
  );
  it.each([
    {
      start: "12.7",
      patches: ["12.7", "12.6", "12.5", "12.4", "12.3", "12.2", "12.1", "11.7"],
      expected: "12.7,12.6,12.5,12.4,12.3,12.2,12.1,11.7",
    },
    {
      start: "12.1",
      patches: ["12.1", "11.7", "11.6", "11.5", "11.4", "11.3", "11.2", "11.1"],
      expected: "12.1,11.7",
    },
  ])(
    "keeps up to eight public comparison versions starting at $start despite missing stats",
    async ({ patches, expected }) => {
      const html = await renderWithLazyContent(
        <CharacterAnalysisClient code={10} initialPatches={[...patches, "11.0", "10.7"]} />
      );
      expect(html).toContain(`data-comparison-versions="${expected}"`);
      expect(html).toContain('data-comparison-patches=""');
      expect(html).toContain("patch-notes-disclosure");
    }
  );

  it("places weapon archetypes, peer links and the first six signatures before patch comparison", () => {
    const member = {
      profileKey: "1_1",
      characterCode: 1,
      characterName: "재키",
      weapon: 1,
      weaponName: "글러브",
    };
    const html = render(
      <CharacterAnalysisClient
        code={10}
        initialPatches={["12.1"]}
        weaponTypeProfiles={{
          "1": {
            groupName: "추격 지속전 · 근접 교란형",
            subtype: "근접 교란",
            peers: [member],
            signatures: Array.from({ length: 7 }, (_, index) => ({
              partnerTypes: [
                { role: "전사", fitRole: "돌진", members: [member] },
                { role: "지원가", fitRole: "보호", members: [] },
              ],
              roleComposition: `조합-${index + 1}`,
              games: 100 + index,
              adjustedResidual: index === 0 ? 0 : -index,
            })),
          },
        }}
      />
    );
    const typeStart = html.indexOf('data-analysis-section="character-type"');
    const patchStart = html.indexOf('data-analysis-section="patch-comparison"');
    const typeSection = html.slice(typeStart, patchStart);
    const reference = html.slice(html.indexOf('data-analysis-section="reference-stats"'));
    expect(typeStart).toBeGreaterThan(html.indexOf("프리게임 치트시트"));
    expect(patchStart).toBeGreaterThan(typeStart);
    expect(html.match(/data-analysis-section="character-type"/g)).toHaveLength(1);
    expect(typeSection).toContain("추격 지속전 · 근접 교란형");
    expect(typeSection).toContain('href="/character/1?weapon=1"');
    expect(typeSection).toContain("TOP 6");
    expect(typeSection).toContain("+0.00 RP");
    expect(typeSection).toContain("-2.00 RP");
    expect(typeSection).toContain("더보기 (6/7)");
    expect(typeSection).toContain("조합-6");
    expect(typeSection).not.toContain("조합-7");
    expect(reference).not.toContain('data-analysis-section="character-type"');
    expect(reference).not.toContain('data-analysis-section="role-combos"');
    expect(reference).not.toContain("추격 지속전 · 근접 교란형");
    expect(reference).not.toContain("dashboard-panel");
    expect(reference).not.toContain(ko.characterRebuild.resilienceUnavailable);
  });

  it("renders all five trait and equipment slots, localized item names and four actual metrics", () => {
    const html = render(
      <BuildRecommendationDetails recommendation={recommendation} status="ready" />
    );
    expect(html.match(/<li\b/g)).toHaveLength(10);
    expect(html.match(/<img\b[^>]*TraitSkillIcon_[^>]*>/g)).toHaveLength(5);
    expect(html).toContain("불괴");
    expect(html).toContain("지역화된 장갑");
    expect(html).toContain("미스릴 갑옷");
    for (const label of [
      "무기",
      "갑옷",
      "머리",
      "팔",
      "다리",
      "픽률",
      "승률",
      "평균순위",
      "평균RP",
    ])
      expect(html).toContain(label);
    for (const metric of ["38.5%", "0.0%", "4.25", "-12.3"]) expect(html).toContain(metric);
  });

  it("distinguishes loading, failed requests and missing aggregates", () => {
    const loading = render(<BuildRecommendationDetails recommendation={null} status="loading" />);
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain(ko.characterRebuild.summary.loading);
    const failed = render(<BuildRecommendationDetails recommendation={null} status="error" />);
    expect(failed).toContain(ko.characterRebuild.summary.loadError);
    const empty = render(<BuildRecommendationDetails recommendation={null} status="ready" />);
    expect(empty).toContain(ko.characterRebuild.summary.traitsUnavailable);
    expect(empty).toContain(ko.characterRebuild.summary.equipmentUnavailable);
    expect(empty).not.toContain("0.0%");
  });

  it("uses snapshot popularity for both the header and the single cheat sheet without lab data", () => {
    const stat = { totalGames: 1000, winRate: 14.1, pickRate: 8, averageRP: 5 };
    const html = render(
      <CharacterAnalysisClient
        code={10}
        initialPatches={["12.7"]}
        initialStats={{ ...stat, weapons: [{ ...stat, bestWeapon: 1 }] } as CharacterStatsResponse}
      />
    );
    expect(html).toMatch(/role="radio" aria-checked="true"[^]*?치유 드론/);
    expect(html).toContain("68.3%");
    expect(html.match(/data-main-core="7200301"/g)).toHaveLength(1);
    expect(html.match(/aria-label="프리게임 치트시트"/g)).toHaveLength(1);
    expect(html.match(/<td\b/g)).toHaveLength(75);
    expect(html).not.toContain("1코어 · 특수재료 분기");
    expect(html).not.toContain("1코어 특수재료 집계가 없습니다");
    const order = [
      "프리게임 치트시트",
      'data-analysis-section="patch-comparison"',
      'data-analysis-section="patch-history"',
      'data-analysis-section="builds"',
    ];
    order.forEach((section, index) => {
      expect(html).toContain(section);
      if (index > 0) expect(html.indexOf(section)).toBeGreaterThan(html.indexOf(order[index - 1]));
    });
    expect(html.match(/data-analysis-section="patch-comparison"/g)).toHaveLength(1);
    expect(html.match(/data-analysis-section="patch-history"/g)).toHaveLength(1);
    expect(html).not.toContain('data-analysis-section="matchups"');
    expect(html).not.toContain('data-analysis-section="power"');
    expect(html).not.toContain(ko.characterRebuild.powerUnavailable);
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain('role="tabpanel"');
  });

  it("attributes 13.2 lab insights separately while 12.7 supplies ranked builds", () => {
    const labData = normalizeCharacterLabData(10, {
      "10_1_7100201": { sampleGames: 40, powerCurve: { killShareByDay: { day4Plus: 0 } }, radar: {
        skillFirepower: 55, basicAttackDPS: 60, killDecisiveness: 50, ccContribution: 40,
        survivability: 70, visionControl: 80,
      } },
    }, {});
    const html = render(
      <CharacterAnalysisClient code={10} initialPatches={["12.7"]} labData={labData}
        weaponTypeProfiles={{ "1": { groupName: "리 다이린 유형", subtype: "교란형", peers: [], signatures: [] } }}
      />
    );
    expect(html).toContain(ko.characterRebuild.snapshotBuildSource.replace("{patch}", "12.7"));
    expect(html).toContain(ko.characterRebuild.source.replace("{patch}", "13.2").replace("{count}", "40"));
    expect(html).not.toContain('<option value="13.2"');
    expect(html).not.toContain('data-analysis-section="power"');
  });

  it.each([7100201, 7200301])(
    "forwards selected snapshot core %s when its lab build is absent",
    (core) => {
      const html = render(
        <QuickRecommendationSummary
          build={null}
          selectedTrait={core}
          characterCode={10}
          patchVersion="12.7"
          tier="DIAMOND_PLUS"
          bestWeapon={1}
          unavailable="미집계"
        />
      );
      expect(html.match(new RegExp(`data-main-core="${core}"`, "g"))).toHaveLength(1);
      expect(html.match(/data-core="true"/g)).toHaveLength(1);
      expect(html.match(/<td\b/g)).toHaveLength(75);
      expect(html).not.toContain("1코어 · 특수재료 분기");
    }
  );

  it("passes the selected snapshot pick rate to power and hides builds without that metric", () => {
    const raw = {
      "10_1_7100201": { sampleGames: 900, powerCurve: { D1D: 1 } },
      "10_1_7200301": { sampleGames: 100, powerCurve: { D1D: 2 } },
    };
    const stat = { totalGames: 1000, winRate: 14.1, pickRate: 8, averageRP: 5 };
    const html = render(
      <CharacterAnalysisClient
        code={10}
        labData={normalizeCharacterLabData(10, raw, {})}
        initialPatches={["13.2", "12.7"]}
        initialStats={{ ...stat, weapons: [{ ...stat, bestWeapon: 1 }] } as CharacterStatsResponse}
      />
    );
    expect(html).toContain('data-analysis-section="power" data-build-key="10_1_7200301"');

    const build = normalizeCharacterLabData(10, raw, {}).builds[0];
    const withoutPickRate = render(
      <QuickRecommendationSummary
        build={build}
        selectedTrait={7100201}
        characterCode={10}
        patchVersion="12.1"
        tier="DIAMOND_PLUS"
        bestWeapon={1}
        unavailable="미집계"
      />
    );
    expect(withoutPickRate).not.toContain('data-analysis-section="power"');
    expect(withoutPickRate).not.toContain('data-analysis-section="matchups"');
    expect(withoutPickRate).not.toContain('data-analysis-section="compositions"');
  });

  it("hides power for a selected snapshot core outside the mainstream lab cohort", () => {
    const raw = {
      "10_1_7100201": { sampleGames: 1000, powerCurve: { D1D: 1 } },
      "10_1_7200301": { sampleGames: 100, powerCurve: { D1D: 2 } },
    };
    const stat = { totalGames: 1000, winRate: 14.1, pickRate: 8, averageRP: 5 };
    const html = render(
      <CharacterAnalysisClient
        code={10}
        labData={normalizeCharacterLabData(10, raw, {})}
        initialPatches={["13.2", "12.7"]}
        initialStats={{ ...stat, weapons: [{ ...stat, bestWeapon: 1 }] } as CharacterStatsResponse}
      />
    );
    // Snapshot popularity (68.3%) cannot restore a lab build with a pick rate below 10%.
    expect(html).toContain('data-selected-trait="7200301"');
    expect(html).not.toContain('data-analysis-section="matchups"');
    expect(html).not.toContain('data-analysis-section="power"');
  });

  it("omits the composition summary and its unavailable message without a trait build", () => {
    const html = render(
      <QuickRecommendationSummary
        build={null}
        characterCode={10}
        patchVersion={null}
        tier="DIAMOND"
        bestWeapon={1}
        unavailable="미집계"
      />
    );
    expect(html).not.toContain('data-analysis-section="compositions"');
    expect(html).not.toContain(ko.characterRebuild.summary.compositionTitle);
    expect(html).not.toContain(ko.characterRebuild.summary.traitCompositionUnavailable);
  });
  it("switches rank power with the selected core while keeping trait compositions removed", () => {
    const composition = (buildKey: string, partner: number, adjustedResidual: number) => ({
      buildKey,
      members: [
        { characterNum: 10, weaponCode: 1 },
        { characterNum: partner, weaponCode: 1 },
        { characterNum: 2, weaponCode: 1 },
      ],
      games: 1234,
      adjustedResidual,
    });
    const raw = {
      "10_1_7100201": {
        sampleGames: 100,
        powerCurve: { killShareByDay: { day1: 40, day2: 10 } },
        recommendedCompositions: [composition("10_1_7100201", 1, 5.1)],
        matchups: { counters: [{ characterNum: 40, advantageDelta: -12, games: 111 }] },
      },
      "10_1_7200301": {
        sampleGames: 100,
        powerCurve: { killShareByDay: { day1: 20, day2: 30 } },
        recommendedCompositions: [composition("10_1_7200301", 3, 8.2)],
        matchups: { counters: [{ characterNum: 37, advantageDelta: -9, games: 222 }] },
      },
    };
    const builds = normalizeCharacterLabData(10, raw, {}).builds;
    const renderCore = (core: number, build = builds.find((entry) => entry.traitCode === core)!) =>
      render(
        <QuickRecommendationSummary
          build={build}
          buildPickRate={50}
          selectedTrait={core}
          characterCode={10}
          patchVersion="12.1"
          tier="DIAMOND_PLUS"
          bestWeapon={1}
          unavailable="미집계"
        />
      );
    const first = renderCore(7100201);
    const second = renderCore(7200301);
    expect(first).toContain('data-main-core="7100201"');
    expect(second).toContain('data-main-core="7200301"');
    expect(first.replace(/<[^>]*>/g, "")).toContain("최고점 · 1일차 상위 50%");
    expect(second.replace(/<[^>]*>/g, "")).toContain("최고점 · 2일차 상위 50%");
    expect(first).not.toContain('data-analysis-section="matchups"');
    expect(second).not.toContain('data-analysis-section="matchups"');
    expect(first).not.toContain('href="/character/40"');
    expect(second).not.toContain('href="/character/40"');
    expect(second).not.toContain('href="/character/37"');
    expect(first).not.toContain("+5.1 RP");
    expect(second).not.toContain("+5.1 RP");
    expect(second).not.toContain("+8.2 RP");
    expect(first).not.toContain('href="/character/1?weapon=1"');
    expect(second).not.toContain('href="/character/3?weapon=1"');
    expect(second).not.toContain('href="/character/1?weapon=1"');
    const mismatched = renderCore(7200301, builds[0]);
    expect(mismatched).not.toContain("+5.1 RP");
    expect(mismatched).not.toContain('href="/character/40"');
    expect(mismatched).not.toContain('data-analysis-section="power"');
    expect(mismatched).not.toContain(ko.characterRebuild.powerUnavailable);
  });
});
