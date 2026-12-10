import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHARACTER_LAB_PATCH,
  normalizeCharacterLabData,
  POWER_PHASES,
  selectCharacterLabBuild,
} from "@/features/character/lib/characterAnalysisData";

const dataDir = path.join(process.cwd(), "public/data/12.1");
const hasLocalAggregates =
  existsSync(path.join(dataDir, "character-lab.json")) &&
  existsSync(path.join(dataDir, "team-resilience.json"));
const load = (name: string) => JSON.parse(readFileSync(path.join(dataDir, `${name}.json`), "utf8"));
const lab = hasLocalAggregates ? load("character-lab") : null;
const team = hasLocalAggregates ? load("team-resilience") : null;

describe("character analysis public aggregates", () => {
  it.skipIf(!hasLocalAggregates)(
    "joins the actual local schema by canonical build key and isolates one character",
    () => {
      const data = normalizeCharacterLabData(10, lab, team, "12.1");
      expect(data.patch).toBe("12.1");
      expect(data.builds).toHaveLength(13);
      expect(data.builds.every((build) => build.characterNum === 10)).toBe(true);
      const build = selectCharacterLabBuild(data.builds, 1, 7100201)!;
      expect(build.buildKey).toBe("10_1_7100201");
      expect(build.sampleGames).toBe(5668);
      expect(build.earlyDeathRate).toBe(14.8);
      expect(build.resilience).toMatchObject({
        grade: "A",
        style: "CLUTCH_CARRY",
        crisisGames: 4676,
      });
      expect(build.counters.map((entry) => entry.characterNum)).toEqual([40, 5, 38]);
      expect(build.prey.map((entry) => entry.characterNum)).toEqual([73, 41, 69]);
    }
  );

  it.skipIf(!hasLocalAggregates)(
    "labels daily shares separately and never fabricates day/night kill pace or item recommendations",
    () => {
      const build = normalizeCharacterLabData(10, lab, team, "12.1").builds[0];
      expect(build.power.metric).toBe("killShare");
      expect(build.power.points).toEqual([
        { phase: "day1", value: 40.7 },
        { phase: "day2", value: 25.3 },
        { phase: "day3", value: 19 },
        { phase: "day4Plus", value: 15 },
      ]);
      expect(build.winRate).toBeNull();
      expect(build.kiosk.every((option) => option.item === null)).toBe(true);
      expect(build.kiosk.find((option) => option.material === "bloodPack")?.pickRate).toBeCloseTo(
        (4529 / 5668) * 100
      );
      expect(build.resilience?.revivedSurvivalRate).toBeNull();
    }
  );

  it("keeps sparse 13.2 lab data scoped to the canonical weapon and trait", () => {
    const data = normalizeCharacterLabData(
      10,
      {
        "10_1_7100201": {
          bestWeapon: 1,
          traitCore: 7100201,
          sampleGames: 33,
          radar: { skillFirepower: 60 },
          tacticalSkills: [null, { code: 110, games: 12, pickRate: 36, winRate: 0 }],
          traitSubStats: { 7010501: { code: 7010501, games: 4 } },
        },
        "10_20_7100201": { bestWeapon: 1, sampleGames: 99 },
        "10_1_7200301_extra": { sampleGames: 99 },
      },
      {
        "10_1_7100201": { traitCore: 7200301, resilienceGrade: "A", crisisGames: 15 },
      }
    );
    expect(data.patch).toBe(CHARACTER_LAB_PATCH);
    expect(data.builds).toHaveLength(1);
    expect(data.builds[0]).toMatchObject({
      sampleGames: 33,
      radar: null,
      resilience: null,
      tacticalSkills: [{ code: 110, games: 12, pickRate: 36, winRate: 0 }],
    });
    expect(selectCharacterLabBuild(data.builds, 20, null)).toBeNull();
  });

  it("preserves core and weapon tactical levels while leaving uncollected core skills absent", () => {
    const weaponSkill = {
      code: 30,
      games: 441,
      pickRate: 52.8,
      winRate: 11.1,
      avgLevel: 1.1,
      maxLevel: 2,
    };
    const coreSkill = {
      code: 70,
      games: 264,
      pickRate: 86,
      winRate: 12.1,
      avgLevel: 1.3,
      maxLevel: 3,
    };
    const { builds } = normalizeCharacterLabData(
      10,
      {
        "10_1_7200301": {
          sampleGames: 307,
          tacticalSkills: [coreSkill],
          weaponTacticalSkills: [weaponSkill],
        },
        "10_1_7100201": {
          sampleGames: 8,
          tacticalSkills: [],
          weaponTacticalSkills: [weaponSkill],
        },
      },
      {}
    );

    const buildWithCore = selectCharacterLabBuild(builds, 1, 7200301);
    expect(buildWithCore?.tacticalSkills).toEqual([coreSkill]);
    expect(buildWithCore?.weaponTacticalSkills).toEqual([weaponSkill]);

    const buildWithoutCore = selectCharacterLabBuild(builds, 1, 7100201);
    expect(buildWithoutCore?.tacticalSkills).toBeUndefined();
    expect(buildWithoutCore?.weaponTacticalSkills).toEqual([weaponSkill]);
  });

  it("supports the documented phase, matchup, kiosk and resilience schema", () => {
    const key = "10_1_7100201";
    const data = normalizeCharacterLabData(
      10,
      {
        [key]: {
          buildKey: key,
          characterNum: 10,
          weaponCode: 1,
          traitCode: 7100201,
          traitName: "불괴",
          sampleGames: 100,
          winRate: 12.5,
          earlyDeathRate: 0,
          averageRank: 4,
          powerCurve: { D1D: 0, D1N: 2.4, D5N: 1.2 },
          kioskRecommendations: {
            forceCore: { id: 123, name: "Test item", pickRate: 20, winRate: 15 },
          },
          matchups: {
            counters: [{ characterNum: 5, advantageDelta: -12, games: 30, winRate: 38 }],
            prey: [{ characterNum: 2, advantageDelta: 6, games: 20, winRate: 56 }],
          },
        },
      },
      {
        [key]: {
          buildKey: key,
          resilienceGrade: "S",
          styleTag: "TACTICAL_BALANCED",
          revivedSurvivalRate: 75,
          killPaceChangeRate: -10,
        },
      }
    ).builds[0];
    expect(data.power.metric).toBe("killPace");
    expect(data.power.points.map((point) => point.phase)).toEqual(POWER_PHASES);
    expect(data.power.points[0].value).toBe(0);
    expect(data.power.points[2].value).toBeNull();
    expect(data.kiosk[0]).toMatchObject({
      item: { id: 123, name: "Test item" },
      pickRate: 20,
      winRate: 15,
    });
    expect(data.kiosk[1].pickRate).toBeNull();
    expect(data.resilience).toMatchObject({
      grade: "S",
      revivedSurvivalRate: 75,
      killPaceChangeRate: -10,
    });
  });

  it.skipIf(!hasLocalAggregates)(
    "resets to the most sampled trait for a new weapon instead of reusing another weapon’s trait",
    () => {
      const builds = normalizeCharacterLabData(10, lab, team).builds;
      expect(selectCharacterLabBuild(builds, 20, 7100201)?.buildKey).toBe("10_20_7000201");
      expect(selectCharacterLabBuild(builds, 1, 7200301)?.buildKey).toBe("10_1_7200301");
      expect(selectCharacterLabBuild(builds, 999, 7100201)).toBeNull();
      expect(selectCharacterLabBuild([], 1, 7100201)).toBeNull();
    }
  );

  it.skipIf(!hasLocalAggregates)(
    "switches first-core materials and both matchup directions with the canonical trait key",
    () => {
      const builds = normalizeCharacterLabData(10, lab, team).builds;
      const indomitable = selectCharacterLabBuild(builds, 1, 7100201)!;
      const healingDrone = selectCharacterLabBuild(builds, 1, 7200301)!;
      expect(indomitable.buildKey).toBe("10_1_7100201");
      expect(healingDrone.buildKey).toBe("10_1_7200301");
      expect(indomitable.kiosk.find((entry) => entry.material === "bloodPack")?.winRate).toBe(12.6);
      expect(healingDrone.kiosk.find((entry) => entry.material === "bloodPack")?.winRate).toBe(
        15.4
      );
      expect(healingDrone.counters).not.toEqual(indomitable.counters);
      expect(healingDrone.prey).not.toEqual(indomitable.prey);
      expect(selectCharacterLabBuild(builds, 1, 7100201)).toBe(indomitable);
    }
  );

  it("keeps missing, invalid and zero-valued measurements distinct", () => {
    const build = normalizeCharacterLabData(
      10,
      {
        "10_1_1": {
          sampleGames: 0,
          winRate: NaN,
          earlyDeathRate: 0,
          kioskRecommendations: { mythril: { pickRate: Infinity, winRate: 101 } },
        },
      },
      {}
    ).builds[0];
    expect(build.winRate).toBeNull();
    expect(build.earlyDeathRate).toBe(0);
    expect(build.kiosk.every((option) => option.pickRate == null && option.winRate == null)).toBe(
      true
    );
    expect(build.power.points.every((point) => point.value == null)).toBe(true);
    expect(build.resilience).toBeNull();
    expect(normalizeCharacterLabData(91, {}, {}).builds).toEqual([]);
  });

  it("rejects mismatched keys and never attaches another build’s resilience", () => {
    expect(normalizeCharacterLabData(10, { "10_1_1": { buildKey: "10_20_1" } }, {}).builds).toEqual(
      []
    );
    const build = normalizeCharacterLabData(
      10,
      { "10_1_1": {} },
      { "10_1_1": { buildKey: "10_20_1", resilienceGrade: "S" } }
    ).builds[0];
    expect(build.resilience).toBeNull();
  });
  it("accepts only exact-build trio aggregates and preserves an order-independent character/weapon key", () => {
    const key = "10_1_7100201";
    const members = [
      { characterNum: 10, weaponCode: 1 },
      { characterNum: 2, weaponCode: 3 },
      { characterNum: 1, weaponCode: 5 },
    ];
    const composition = { buildKey: key, members, games: 100, adjustedResidual: 5.1 };
    const data = normalizeCharacterLabData(
      10,
      {
        [key]: {
          recommendedCompositions: [
            composition,
            { ...composition, members: [...members].reverse() },
            { ...composition, buildKey: "10_1_7200301", adjustedResidual: 999 },
            { ...composition, members: [members[0], members[1], members[1]] },
            {
              ...composition,
              members: [{ characterNum: 10, weaponCode: 20 }, members[1], members[2]],
            },
          ],
        },
      },
      {}
    );
    expect(data.builds[0].compositions).toEqual([
      {
        compositionKey: "1_5-2_3-10_1",
        members: [members[2], members[1], members[0]],
        games: 100,
        adjustedResidual: 5.1,
      },
    ]);
    expect(
      normalizeCharacterLabData(10, { "10_1_7200301": {} }, {}).builds[0].compositions
    ).toEqual([]);
  });
});
