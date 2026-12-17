import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  assignTier,
  computeMetaScores,
  getMetaRankingKey,
} from "@/features/rankings/components/utils";
import type { CharacterRankingData } from "@/features/rankings/lib/ranking";
import {
  aggregateStats,
  createDataset,
  readEquipmentPickRates,
  readTacticalPickRates,
  readTraitPickRates,
  roleFeatures,
} from "../../../../scripts/lib/patch-forecast-dataset.mjs";
import {
  changesForWeapon,
  directFeatures,
  parseValueSummary,
} from "../../../../scripts/lib/patch-forecast-features.mjs";
import { fitRidge, predictRows, trainModel } from "../../../../scripts/lib/patch-forecast-model-core.mjs";
import * as forecastSource from "../../../../scripts/lib/patch-forecast-source.mjs";
import { forecast } from "../../../../scripts/patch-forecast-model.mjs";

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  const { forecastSnapshotFs } = await import("./fixtures/forecastSnapshot.mjs");
  return { ...fs, ...forecastSnapshotFs(fs) };
});

const cliArgs = [
  "--import",
  "./src/features/patches/__tests__/fixtures/preloadForecastSnapshot.mjs",
  "scripts/patch-forecast-model.mjs",
];

describe("패치 수치와 변경 범위", () => {
  it.each([
    ["80% → 85%", [80], [85], 6.25],
    ["930 → 900", [930], [900], (-100 * 30) / 930],
    ["1초 → 1.2초", [1], [1.2], 20],
    ["10/15/20 → 15/20/25", [10, 15, 20], [15, 20, 25], (50 + 100 / 3 + 25) / 3],
    [
      "70/85/100/115/130 → 70/95/120/145/170",
      [70, 85, 100, 115, 130],
      [70, 95, 120, 145, 170],
      (10 / 85 + 20 / 100 + 30 / 115 + 40 / 130) * 20,
    ],
    ["기본 100 → 120, 계수 50% → 40%", [100, 50], [120, 40], 0],
  ] as const)("%s", (summary, before, after, pct) => {
    const parsed = parseValueSummary(summary, "buff");
    expect(parsed).toMatchObject({ before, after, missing: false, direction: Math.sign(pct) });
    expect(parsed.relativeChangePct).toBeCloseTo(pct);
  });

  it.each([
    ["신규 효과", "buff", 1],
    ["체력 흡수 → 보호막", "rework", 0],
    ["10/20 → 15", "nerf", -1],
    ["0초 → 1초", "buff", 1],
    [undefined, "nerf", -1],
  ])("정량화할 수 없는 %s", (summary, type, direction) => {
    expect(parseValueSummary(summary, type)).toMatchObject({
      missing: true,
      relativeChangePct: null,
      direction,
    });
  });

  it("무기 숙련도는 기본 공격 계열과 스킬 증폭의 부호 있는 강도를 각각 누적한다", () => {
    const mastery = { target: "권총 무기 숙련도", changeType: "nerf", valueSummary: "4% → 3%" };
    const features = directFeatures([
      { ...mastery, description: ["레벨 당 기본 공격 증폭 감소"] },
      { ...mastery, target: "권총 숙련도 · 공격 속도" },
      {
        ...mastery,
        target: "권총 숙련도 · 치명타 확률",
        changeType: "buff",
        valueSummary: "2% → 3%",
      },
      { ...mastery, target: "레벨당 스킬 증폭", weaponMasteryCode: 9 },
      { ...mastery, target: "기본 공격력" },
    ]);
    expect(features.masteryBasicAmp).toBeCloseTo(-2 * (1 + Math.log1p(0.25)) + 1 + Math.log1p(0.5));
    expect(features.masterySkillAmp).toBeCloseTo(-(1 + Math.log1p(0.25)));
    expect(features).toMatchObject({ weaponMastery: 4, skillFlatStrength: 0 });
  });

  it("스킬 계수와 유틸을 구분하고, 같은 계수가 유지된 고정 피해는 고정 수치에만 반영한다", () => {
    const features = directFeatures([
      {
        target: "사격(권총 Q) · 피해량",
        weaponMasteryCode: 9,
        changeType: "buff",
        valueSummary: "100(+스킬 증폭의 40%) → 100(+스킬 증폭의 60%)",
      },
      {
        target: "패시브(P) · 피해량",
        changeType: "nerf",
        valueSummary: "100(+스킬 증폭의 40%) → 80(+스킬 증폭의 40%)",
      },
      {
        target: "도약(R)",
        changeType: "buff",
        description: ["재사용 대기시간이 감소합니다."],
        valueSummary: "20초 → 10초",
      },
      { target: "속박(W) · 지속 시간 계수", changeType: "nerf", valueSummary: "100% → 80%" },
    ]);
    const mixed = -(1 + Math.log1p(0.2));
    expect(features.skillRatioStrength).toBeCloseTo(1 + Math.log1p(0.25) + mixed);
    expect(features.skillUtilityStrength).toBeCloseTo(1 + Math.log1p(0.5) + mixed);
    expect(features.skillFlatStrength).toBeCloseTo(-(1 + Math.log1p(0.1)));
    expect(features).toMatchObject({ masterySkillAmp: 0, basicSkill: 2, ultimate: 1, passive: 1 });
  });

  it("공용 변경과 해당 무기의 숙련도만 적용하고 후속 핫픽스를 제외한다", () => {
    const common = {
      target: "사격(Q) · 둔화 지속 시간",
      changeType: "buff",
      valueSummary: "1초 → 1.2초",
    };
    const mastery = { ...common, target: "활 무기 숙련도" };
    const specific = { ...common, weaponMasteryCode: 8, target: "궁극기(R) 쿨다운" };
    const notes = [common, mastery, specific, { ...common, target: "기본 체력 (핫픽스)" }];
    const codes = new Map([["활", 7]]);
    const changes = changesForWeapon(notes, 8, codes);
    expect(changes).toEqual([common, specific]);
    expect(changesForWeapon(notes, 7, codes)).toEqual([common, mastery]);
    expect(directFeatures(changes)).toMatchObject({
      buff: 2,
      basicSkill: 1,
      ultimate: 1,
      cooldown: 1,
      ccDuration: 1,
    });
  });
});

describe("표준화 Ridge 회귀", () => {
  it("독립 선형 피처의 기울기와 절편을 복원하고 상수 피처를 무시한다", () => {
    const x = [
      [1, 1, 5],
      [1, -1, 5],
      [-1, 1, 5],
      [-1, -1, 5],
    ];
    const fit = fitRidge(
      x,
      x.map(([a, b]) => 7 + 3 * a - 4 * b),
      1e-8
    );
    expect(fit.intercept).toBeCloseTo(7);
    expect(fit.weights[0]).toBeCloseTo(3);
    expect(fit.weights[1]).toBeCloseTo(-4);
    expect(fit.weights[2]).toBe(0);
    expect(fit.predict([2, 0.5, 5])).toBeCloseTo(11);
    expect(fit.residualSD).toBeLessThan(1e-6);
  });
});

describe("로컬 DIAMOND_PLUS 시계열", () => {
  const dataset = createDataset("app");
  it("여섯 역할군 중 해당 역할에만 원핫과 부호 있는 변경 강도를 적용한다", () => {
    const roles = ["Tanks", "Warriors", "Assassins", "Skilldealers", "Rangers", "Supports"];
    for (const active of [...roles, null]) {
      for (const strength of [-2, 0, 3]) {
        const features = roleFeatures(active?.toLowerCase(), {
          netStrength: strength,
          masteryBasicAmp: -1.25,
        });
        for (const role of roles) {
          expect(features[`role${role}`]).toBe(Number(role === active));
          expect(features[`role${role}Strength`]).toBe(role === active ? strength : 0);
        }
        expect(features.roleRangersMasteryBasicAmp).toBe(active === "Rangers" ? -1.25 : 0);
      }
    }
  });

  it("당시 공개된 역할만 사용하고 무기별 직접 변경을 동일한 역할 피처로 학습·예측한다", () => {
    const isol = (patch: string) =>
      dataset.inputs(patch).find(({ prev }) => prev.characterNum === 9 && prev.bestWeapon === 10)!;
    expect(isol("10.4")).toMatchObject({
      role: null,
      features: { roleSkilldealers: 0, roleRangers: 0 },
    });
    expect(isol("11.3")).toMatchObject({
      role: "skilldealers",
      features: { roleSkilldealers: 1, roleRangers: 0 },
    });
    expect(isol("11.4")).toMatchObject({
      role: "rangers",
      features: { roleSkilldealers: 0, roleRangers: 1 },
    });
    const rows = dataset.inputs("13.3", "13.2");
    const nadine = rows.filter(({ prev }) => prev.characterNum === 6);
    const bow = nadine.find(({ prev }) => prev.bestWeapon === 7)!;
    const crossbow = nadine.find(({ prev }) => prev.bestWeapon === 8)!;
    expect(bow.features).toMatchObject({ roleSkilldealers: 1, roleSkilldealersStrength: 0 });
    expect(crossbow.features.netStrength).toBeGreaterThan(0);
    expect(crossbow.features).toMatchObject({
      roleRangers: 1,
      roleRangersStrength: crossbow.features.netStrength,
      roleSkilldealersStrength: 0,
    });
    const ranger = dataset
      .trainingBefore("12.3")
      .find(({ role, features }) => role === "rangers" && features.masteryBasicAmp !== 0)!;
    expect(ranger.features.roleRangersMasteryBasicAmp).toBe(ranger.features.masteryBasicAmp);
  });

  it("기본값은 지시서의 경계이며 앱 경계도 재현한다", () => {
    const scores = [0.8, 0.3, -0.2, -0.25, -0.7, -0.8, -1.01];
    expect(scores.map(dataset.tierForScore)).toEqual(scores.map(assignTier));
    expect(scores.map(createDataset().tierForScore)).toEqual(["S", "A", "B", "C", "C", "D", "D"]);
  });

  it("상위권 중복 표본을 제외하고 합산 후 RP 입장료를 한 번 적용한다", () => {
    const row = {
      characterNum: 1,
      bestWeapon: 2,
      totalGames: 10,
      totalWins: 1,
      totalTop3: 4,
      totalRP: 600,
    };
    const observed = aggregateStats(
      [
        { ...row, tier: "DIAMOND" },
        { ...row, tier: "MITHRIL", totalRP: 800 },
        { ...row, tier: "METEORITE" },
        { ...row, tier: "IN1000" },
      ],
      "12.4"
    );
    expect(observed).toHaveLength(1);
    expect(observed[0]).toMatchObject({
      totalGames: 30,
      winRate: 10,
      top3Rate: 40,
      pickRate: 100,
      tier: "B",
    });
    expect(observed[0].averageRP).toBeCloseTo(2000 / 30 - 45);
  });

  function stat(
    characterNum: number,
    bestWeapon: number,
    tier: string,
    totalGames: number,
    rp: number
  ) {
    return {
      characterNum,
      bestWeapon,
      tier,
      totalGames,
      totalRP: rp * totalGames,
      totalWins: 0,
      totalTop3: 0,
    };
  }

  it("풀 RP와 티어 비중을 게임 수로 가중하고 무기별 편중도와 20판 이상 RP 격차를 계산한다", () => {
    const rows = aggregateStats(
      [
        stat(1, 2, "DIAMOND", 80, 50),
        stat(1, 2, "MITHRIL", 20, 78),
        stat(1, 3, "DIAMOND", 19, 50),
        stat(1, 3, "METEORITE", 40, 60),
        stat(1, 3, "MITHRIL", 41, 78),
        stat(27, 2, "DIAMOND", 10, 50),
        stat(27, 3, "DIAMOND", 10, 50),
        stat(27, 2, "MITHRIL", 10, 78),
        stat(27, 3, "MITHRIL", 10, 78),
        stat(1, 2, "IN1000", 999, 100),
      ],
      "12.4"
    );
    const cohort = {
      cohortMeanRP: (119 * 50 + 40 * 60 + 81 * 78) / 240 - 45,
      cohortMithrilShare: 81 / 240,
      cohortMeteoriteShare: 40 / 240,
    };
    expect(rows).toHaveLength(3);
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          characterNum: 1,
          bestWeapon: 2,
          cohort,
          charMithrilShare: 0.2,
          mithrilSkew: 0.2 - cohort.cohortMithrilShare,
          highTierRPGap: 78 - 58 - (50 - 45),
        }),
        expect.objectContaining({
          characterNum: 1,
          bestWeapon: 3,
          charMithrilShare: 0.41,
          mithrilSkew: 0.41 - cohort.cohortMithrilShare,
          highTierRPGap: 0,
        }),
        expect.objectContaining({
          characterNum: 27,
          bestWeapon: 0,
          totalGames: 40,
          charMithrilShare: 0.5,
          highTierRPGap: 15,
        }),
      ])
    );
  });

  it("12.3 다이아+ 재키 쌍검 장비 파일의 무기 타입별 전체 게임 수로 채택률을 나눈다", () => {
    // Three eligible tiers contribute 3 + 2 + 5 dual-sword games.
    const rates = readEquipmentPickRates("12.3", 1, 18);
    expect(rates.get(103501)).toBeCloseTo(3 / 10, 10);
    expect(rates.get(202505)).toBeCloseTo(5 / 10, 10);
    expect(rates.get(204507)).toBeCloseTo(3 / 10, 10);
    expect(rates.has(102504)).toBe(false); // two-handed sword
    expect(rates.has(7000401)).toBe(false); // main trait
    expect(readEquipmentPickRates("12.3", 1, 999).size).toBe(0);
    expect(readEquipmentPickRates("12.3", 999, 18).size).toBe(0);
  });

  it("13.2 재키 양손검의 다이아+ 5,637판에서 다섯 특성 슬롯과 전술 스킬을 집계한다", () => {
    // Diamond 3,539 + Meteorite 1,642 + Mithril 456, with each build weighted by games.
    const traits = readTraitPickRates("13.2", 1, 16);
    for (const [code, games] of [
      [7000401, 5475],
      [7010901, 4987],
      [7011401, 4553],
      [7110101, 5208],
      [7110201, 3018],
    ]) {
      expect(traits.get(code)).toBeCloseTo(games / 5637, 10);
    }
    expect(traits.has(7010701)).toBe(false);
    const tactical = readTacticalPickRates("13.2", 1, 16);
    expect(tactical.get(30)).toBeCloseTo(5517 / 5637, 10);
    expect(tactical.get(160)).toBeCloseTo(46 / 5637, 10);
    expect([...tactical.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    expect(readTraitPickRates("13.2", 27, 0).get(7010701)).toBeCloseTo(126 / 7838, 10);
    expect(readTacticalPickRates("13.2", 27, 0).get(160)).toBeCloseTo(1656 / 7838, 10);
    for (const read of [readTraitPickRates, readTacticalPickRates]) {
      expect(read("13.2", 1, 999).size).toBe(0);
      expect(read("13.2", 999, 16).size).toBe(0);
    }
  });

  it("불괴의 근거리·원거리 변경은 알렉스의 해당 무기 게임만 분자에 포함한다", () => {
    // Both numerators use the ten-game, pooled-weapon denominator.
    expect(readTraitPickRates("12.2", 27, 0, "melee").get(7100201)).toBeCloseTo(2 / 10, 10);
    expect(readTraitPickRates("12.2", 27, 0, "ranged").get(7100201)).toBeCloseTo(3 / 10, 10);
  });

  it("13.3 들개 탈·상처 악화·리펄서와 채찍 D 강도를 실제 사용자에게만 반영한다", () => {
    const rows = dataset.inputs("13.3", "13.2");
    const profile = (character: number, weapon: number) =>
      rows.find(({ prev }) => prev.characterNum === character && prev.bestWeapon === weapon)!;
    const jackie = profile(1, 16).features;
    const sissela = profile(15, 5).features;
    const dog = 1 + Math.log1p(1);
    const wound = 1 + Math.log1p(0.1);
    // Repulsor changes one of three damage terms (0.6% → 0.5%).
    const repulsor = -(1 + Math.log1p(1 / 6 / 3));
    expect(jackie.traitExposure).toBeCloseTo((4553 / 5637) * dog, 10);
    expect(sissela.traitExposure).toBeCloseTo((3 * dog + 4121 * wound) / 4198, 10);
    expect(profile(45, 4).features.traitExposure).toBe(0);
    expect(profile(8, 22).features.tacticalExposure).toBeCloseTo((5842 / 6280) * repulsor, 10);
    // Across a gap all usage comes from the explicitly selected 12.7 build files.
    const earlier = dataset
      .inputs("13.3", "12.7")
      .find(({ prev }) => prev.characterNum === 1 && prev.bestWeapon === 16)!.features;
    expect(earlier.traitExposure).toBeCloseTo((4 * dog + wound) / 5, 10);
    expect(earlier.tacticalExposure).toBeCloseTo(repulsor / 5, 10);
    const whip = 1 + Math.log1p((20 / 40 + 20 / 70 + 20 / 100 + 5 / 20) / 6);
    expect(profile(47, 4).direct).toBe(false);
    for (const row of rows) {
      expect(row.features.weaponSkillStrength).toBeCloseTo(
        row.prev.bestWeapon === 4 ? whip : 0,
        10
      );
    }
  });

  it("13.3 트윈보우와 고스트의 상·하향을 직전 사용률로 가중하고 같은 코드의 수동 입력을 우선한다", () => {
    const base = dataset.inputs("13.3", "13.2");
    const neutral = dataset.inputs("13.3", "13.2", [
      { itemCode: 114405, changeType: "rework" },
      { itemCode: 202510, changeType: "rework" },
    ]);
    const difference = (character: number) => {
      const i = base.findIndex(({ prev }) => prev.characterNum === character);
      return base[i].features.itemExposure - neutral[i].features.itemExposure;
    };
    const twinbow = -(1 + Math.log1p(2 / 65));
    const ghost = Math.log1p(2 / 8) - Math.log1p((10 / 20 + 5 / 25) / 3);
    expect(difference(8)).toBeCloseTo((3727 / 5922) * ghost, 10);
    expect(difference(92)).toBeCloseTo((14951 * twinbow + 20 * ghost) / 40623, 10);
  });

  it("12.7 공식 장비 변경과 수동 추가 항목은 명시한 기준 패치에서 한 번씩 반영한다", () => {
    const dualSwords = (rows: ReturnType<typeof dataset.inputs>) =>
      rows.find(({ prev }) => prev.characterNum === 1 && prev.bestWeapon === 18)!.features
        .itemExposure;
    const rates = readEquipmentPickRates("12.6", 1, 18);
    const chain = { itemCode: 203511, changeType: "buff", valueSummary: "12 → 13" };
    const history = rates.get(203511)! * (1 + Math.log1p(1 / 12));
    expect(dualSwords(dataset.inputs("12.7"))).toBeCloseTo(history, 10);
    const items = [
      chain,
      { itemCode: 202505, changeType: "buff", valueSummary: "10 → 12" },
      { itemCode: 202505, changeType: "nerf", valueSummary: "50 → 45" },
    ];
    const extra = Math.log1p(0.2) - Math.log1p(0.1);
    expect(dualSwords(dataset.inputs("12.7", "12.6", items))).toBeCloseTo(
      history + rates.get(202505)! * extra,
      10
    );
    expect(dualSwords(dataset.inputs("12.7", "12.3", items))).toBeCloseTo(
      (5 / 10) * extra,
      10
    );
  });

  it("명시한 기준 패치와 그 직전 통계만 읽어 코호트 변화를 계산한다", () => {
    const readJson = forecastSource.readJson;
    const reads: string[] = [];
    const spy = vi.spyOn(forecastSource, "readJson").mockImplementation((file) => {
      if (basename(dirname(file)) !== "stats") return readJson(file);
      const patch = basename(file, ".json");
      reads.push(patch);
      if (!["12.4", "12.5"].includes(patch)) throw new Error(`Unexpected stats read: ${patch}`);
      const mithril = patch === "12.4" ? 20 : 40;
      return [
        stat(1, 2, "MITHRIL", mithril, 78),
        stat(1, 2, "DIAMOND", 100 - mithril, 50),
        stat(1, 3, "METEORITE", 100, 60),
      ];
    });
    try {
      const inputs = createDataset("app").inputs("12.7", "12.5");
      expect(reads.sort()).toEqual(["12.4", "12.5"]);
      const row = inputs.find((input) => input.prev.bestWeapon === 2);
      expect(row?.features).toMatchObject({
        patchMinor: 7,
        cohortMithrilShare: 0.2,
        cohortMeteoriteShare: 0.5,
        deltaCohortMithrilShare: 0.1,
        charMithrilShare: 0.4,
        mithrilSkew: 0.2,
        highTierRPGap: 15,
        itemExposure: 0,
      });
    } finally {
      spy.mockRestore();
    }
    expect(dataset.inputs("12.2")[0].features.deltaCohortMithrilShare).toBe(0);
    const later = forecast(dataset, "12.7", "12.5");
    expect(later.trainingPatches.at(-1)).toBe("12.5");
    expect(later.ridgeLambda).toBe(500);
    const earlier = trainModel(dataset.trainingBefore("12.7", "12.1"), "12.7");
    expect(earlier.lambda).toBe(10);
    expect(earlier.names).not.toContain("roleRangersMasteryBasicAmp");
  });

  it("공통 RP 상승분을 학습에서 제거하고 개별 실험체의 상대 변화는 보존한다", () => {
    const readJson = forecastSource.readJson;
    const spy = vi.spyOn(forecastSource, "readJson").mockImplementation((file) => {
      if (basename(dirname(file)) !== "stats") return readJson(file);
      const patch = basename(file, ".json");
      const shift = ["12.6", "12.7"].includes(patch) ? 8 : 0;
      const buff = patch === "12.7" ? 10 : 0;
      return [
        stat(1, 2, "DIAMOND", 150, 50 + shift + buff),
        stat(1, 3, "MITHRIL", 100, 78 + shift),
      ];
    });
    try {
      const local = createDataset("app");
      const observations = local.observations("12.6");
      expect(observations).toHaveLength(2);
      for (const row of observations) {
        expect(row.targets.deltaAverageRP).toBe(8);
        expect(row.targets.excessDeltaRP).toBeCloseTo(0);
      }
      const inputs = local.inputs("12.7");
      const model = trainModel(observations, "12.7");
      const predicted = predictRows(model, inputs, local.tierForScore, false);
      predicted.forEach((row, i) =>
        expect(row.expected.averageRP).toBeCloseTo(inputs[i].prev.averageRP)
      );

      // Only the 150-game weapon gains another 10 RP: the 250-game pool gains 6.
      const next = local.observations("12.7");
      expect(next.find((row) => row.prev.bestWeapon === 2)?.targets.excessDeltaRP).toBeCloseTo(4);
      expect(next.find((row) => row.prev.bestWeapon === 3)?.targets.excessDeltaRP).toBeCloseTo(-6);
    } finally {
      spy.mockRestore();
    }
  });

  it("산식 전환은 RP 타깃만 마스킹하고 새 산식의 첫 코호트에서는 변화 없음으로 예측한다", () => {
    const transition = dataset.observations("12.4");
    expect(transition.length).toBeGreaterThan(0);
    for (const row of transition) {
      expect(row.prevPatch).toBe("12.3");
      expect(row.targets.deltaAverageRP).toBeNull();
      expect(row.targets.excessDeltaRP).toBeNull();
      expect(Number.isFinite(row.targets.deltaWinRate)).toBe(true);
      expect(row.prev.totalGames).toBeGreaterThanOrEqual(100);
      expect(row.next.totalGames).toBeGreaterThanOrEqual(100);
    }
    const history = dataset.trainingBefore("12.6");
    const model = trainModel(history, "12.6");
    expect(model.models.deltaAverageRP.samples).toBe(dataset.observations("12.5").length);
    expect(model.models.deltaMetaScore.samples).toBe(history.length);
    const first = forecast(dataset, "12.5");
    expect(first.trainingSamples.deltaAverageRP).toBe(0);
    expect(first.predictions.every((p) => p.delta.deltaAverageRP === 0)).toBe(true);
  });

  it("목표 관측값 없이 이전 패치만으로 전체 티어 분포와 과거 사례를 산출한다", () => {
    const onlyBefore = {
      ...dataset,
      observations: () => {
        throw new Error("target stats accessed");
      },
    };
    const report = forecast(onlyBefore, "12.4");
    expect(report.trainingPatches.at(-1)).toBe("12.3");
    expect(report.trainingPatches).not.toContain("11.0");
    expect(report.predictions.some((p) => !p.direct)).toBe(true);
    expect(report.predictions.some((p) => p.direct)).toBe(true);
    const previous = dataset.inputs("12.4", "12.3").map((row) => row.prev);
    const rankings = report.predictions.map((p, i) => ({
      ...previous[i],
      ...p.expected,
      averageRP: previous[i].averageRP,
    })) as CharacterRankingData[];
    const scores = computeMetaScores(rankings);
    const order = ["D", "C", "B", "A", "S"];
    report.predictions.forEach((p, i) => {
      expect(p.delta.deltaAverageRP).toBeNull();
      expect(p.tierMid).toBe(assignTier(scores.get(getMetaRankingKey(rankings[i]))!));
      expect(order.indexOf(p.tierLow)).toBeLessThanOrEqual(order.indexOf(p.tierMid));
      expect(order.indexOf(p.tierHigh)).toBeGreaterThanOrEqual(order.indexOf(p.tierMid));
      expect(p.analogs).toHaveLength(3);
      expect(p.analogs.every((a) => report.trainingPatches.includes(a.patch))).toBe(true);
      expect(p.topFactors.deltaMetaScore.length).toBeGreaterThan(0);
    });
    expect(() => dataset.baseline("12.4", "12.5")).toThrow();
    expect(() => dataset.baseline("12.0")).toThrow();
  });

  it("predict --items는 공식 목록을 보완하는 장비 변경을 전달한다", () => {
    const directory = mkdtempSync(join(tmpdir(), "patch-forecast-"));
    try {
      const items = join(directory, "items.json");
      const out = join(directory, "forecast.json");
      writeFileSync(
        items,
        JSON.stringify([{ itemCode: 202505, changeType: "nerf", valueSummary: "75 → 70" }])
      );
      execFileSync(
        process.execPath,
        [
          ...cliArgs,
          "predict",
          "--patch",
          "13.2",
          "--prev",
          "12.7",
          "--tier-scale",
          "app",
          "--items",
          items,
          "--out",
          out,
        ],
        { cwd: forecastSource.frontend }
      );
      const withItems = JSON.parse(readFileSync(out, "utf8")) as ReturnType<typeof forecast>;
      const withoutItems = forecast(dataset, "13.2", "12.7");
      const key = { characterNum: 1, bestWeapon: 18 };
      const projected = (report: typeof withoutItems) =>
        report.predictions.find((row) => getMetaRankingKey(row) === getMetaRankingKey(key))!
          .expected.winRate;
      expect(withItems.trainingPatches).toEqual(withoutItems.trainingPatches);
      expect(projected(withItems)).not.toBeCloseTo(projected(withoutItems), 8);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 15_000);

  it("실제 backtest CLI가 한 패치의 세 모델을 유한한 적중률과 오차로 출력한다", () => {
    const frontend = fileURLToPath(new URL("../../../../", import.meta.url));
    const output = execFileSync(
      process.execPath,
      [...cliArgs, "backtest", "--eval-patches", "12.7"],
      { cwd: frontend, encoding: "utf8" }
    );
    expect(output).not.toMatch(/NaN|Infinity|undefined/);
    for (const name of ["Naive", "Ridge", "Manual"]) {
      const line = output
        .split("\n")
        .find((line) => line.startsWith(`| 12.7 | 정성 공통 | ${name} |`))!;
      const cells = line.split("|").map((cell) => cell.trim());
      expect(Number(cells[4])).toBeGreaterThan(0);
      expect(Number(cells[5])).toBeGreaterThanOrEqual(0);
      expect(Number(cells[5])).toBeLessThanOrEqual(100);
      if (name === "Manual") expect(cells[8]).toBe("—");
      else expect(cells[8]).toMatch(/^\d+\.\d+\/\d+\.\d+$/);
    }
  }, 15_000);
});
