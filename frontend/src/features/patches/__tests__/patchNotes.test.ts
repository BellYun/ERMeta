import { describe, expect, it } from "vitest";
import { PATCH_12_4_BALANCE_CONTEXT, PATCH_12_4_SOURCE } from "@/data/12.4-balance-context";
import { get12_4ItemExposure, PATCH_12_4_ITEM_EXPOSURE } from "@/data/12.4-item-exposure";
import { PATCH_12_5_BALANCE_CONTEXT, PATCH_12_5_SOURCE } from "@/data/12.5-balance-context";
import { get12_5ItemExposure, get12_5TraitExposure } from "@/data/12.5-item-exposure";
import prepatchStats from "@/data/12.5-prepatch-stats.json";
import { get12_6ItemExposure } from "@/data/12.6-item-exposure";
import prepatch126Stats from "@/data/12.6-prepatch-stats.json";
import { get12_7ItemExposure } from "@/data/12.7-item-exposure";
import prepatch127Stats from "@/data/12.7-prepatch-stats.json";
import { getForecastItemChanges } from "@/data/patch-indirect-changes";
import {
  getAllPatchVersions,
  getCharacterPatchHistory,
  getCharacterPatchNote,
  getNotesByPatch,
  getPatchSummary,
  getStatsPatchVersions,
  getVisibleStatsPatchVersions,
  PATCH_NOTES,
} from "@/data/patch-notes";
import {
  getCharacterTierForecasts,
  getPatchTierForecasts,
  getPatchTierForecastVersions,
} from "@/data/patch-tier-forecasts";
import {
  buildHomeMetaView,
  DEFAULT_HOME_TIER,
  type HomeMetaStatRow,
} from "@/features/home/lib/homeMetaShared";
import {
  assignTier,
  computeMetaScores,
  getMetaRankingKey,
} from "@/features/rankings/components/utils";

describe("character patch history", () => {
  it("keeps versions above 13.3 out of the public catalog and character history", () => {
    const lastPatchNote = getCharacterPatchHistory(5)[0];
    PATCH_NOTES.push({ ...lastPatchNote, patch: "13.4" }, { ...lastPatchNote, patch: "14.0" });

    try {
      expect(getAllPatchVersions()[0]).toBe("13.3");
      expect(getVisibleStatsPatchVersions()[0]).toBe("13.3");
      expect(getCharacterPatchHistory(5).map((note) => note.patch)).not.toContain("13.4");
      expect(getCharacterPatchHistory(5).map((note) => note.patch)).not.toContain("14.0");
    } finally {
      PATCH_NOTES.splice(-2);
    }
  });

  it("shows every recorded change beyond the five recent stats patches", () => {
    const history = getCharacterPatchHistory(5);
    const patches = history.map((note) => note.patch);

    expect(patches.length).toBeGreaterThan(5);
    expect(patches).toContain("10.1");
    expect(patches).toContain("12.0");
    expect(patches.indexOf("12.0")).toBeLessThan(patches.indexOf("10.1"));
    expect(history.every((note) => note.changes.length > 0)).toBe(true);
    expect(getVisibleStatsPatchVersions()).not.toContain("10.1");
    expect(getVisibleStatsPatchVersions()).not.toContain("12.0");
  });

  it("includes preseason changes that are excluded from stats", () => {
    const patches = getCharacterPatchHistory(6).map((note) => note.patch);

    expect(patches).toContain("11.0");
    expect(patches).toContain("12.0");
  });
});

describe("11.7 patch notes", () => {
  it("11.7을 패치 목록에 노출한다", () => {
    expect(getAllPatchVersions()).toContain("11.7");
  });

  it("메인과 실험체 분석에서 11.1부터 노출한다", () => {
    expect(getVisibleStatsPatchVersions()).toContain("11.7");
    expect(getVisibleStatsPatchVersions()).toContain("11.1");
    expect(getVisibleStatsPatchVersions()).not.toContain("11.0");
    expect(getVisibleStatsPatchVersions()).not.toContain("10.7");
  });

  it("공식 실험체 변경 수와 유형을 보존한다", () => {
    expect(getNotesByPatch("11.7")).toHaveLength(25);
    expect(getPatchSummary("11.7")).toEqual({
      patch: "11.7",
      totalChanges: 27,
      buffs: 12,
      nerfs: 15,
      reworks: 0,
      characterCount: 25,
    });
  });

  it("상향과 하향이 함께 있는 리오 변경을 각각 기록한다", () => {
    const rio = getCharacterPatchNote(31, "11.7");

    expect(rio?.changes.map((change) => change.changeType)).toEqual(["buff", "nerf"]);
  });
});

describe("12.0 patch notes", () => {
  it("12.0 핫픽스 변경까지 보존한다", () => {
    expect(getAllPatchVersions()).toContain("12.0");
  });

  it("프리시즌 12.0을 통계 패치 목록에서는 제외한다", () => {
    expect(getStatsPatchVersions()).not.toContain("12.0");
    expect(getStatsPatchVersions()).toContain("12.1");
  });

  it("공식 실험체 변경 수와 유형을 보존한다", () => {
    expect(getNotesByPatch("12.0")).toHaveLength(25);
    expect(getPatchSummary("12.0")).toEqual({
      patch: "12.0",
      totalChanges: 74,
      buffs: 35,
      nerfs: 29,
      reworks: 10,
      characterCount: 25,
    });
  });

  it("상향과 하향이 함께 있는 다니엘 변경을 각각 기록한다", () => {
    const daniel = getCharacterPatchNote(37, "12.0");

    expect(daniel?.changes.map((change) => change.changeType)).toEqual(["buff", "nerf", "nerf"]);
  });
});

describe("12.1 patch notes", () => {
  it("12.1을 패치 및 통계 이력에 보존한다", () => {
    expect(getAllPatchVersions()).toContain("12.1");
    expect(getStatsPatchVersions()).toContain("12.1");
  });

  it("공식 실험체 변경 수와 유형을 보존한다", () => {
    expect(getNotesByPatch("12.1")).toHaveLength(23);
    expect(getPatchSummary("12.1")).toEqual({
      patch: "12.1",
      totalChanges: 34,
      buffs: 12,
      nerfs: 21,
      reworks: 1,
      characterCount: 23,
    });
  });

  it("12.1b 핫픽스 실험체 변경을 누적한다", () => {
    expect(getCharacterPatchNote(47, "12.1")?.changes).toHaveLength(2);
    expect(getCharacterPatchNote(28, "12.1")?.changes).toHaveLength(4);
    expect(getCharacterPatchNote(1, "12.1")?.changes).toHaveLength(2);
    expect(getCharacterPatchNote(54, "12.1")?.changes).toHaveLength(1);
  });

  it("상향과 하향이 함께 있는 엘레나 변경을 각각 기록한다", () => {
    const elena = getCharacterPatchNote(50, "12.1");

    expect(elena?.changes.map((change) => change.changeType)).toEqual(["buff", "nerf"]);
  });
});

describe("12.2 patch notes", () => {
  it("12.2를 패치 및 통계 이력에 유지한다", () => {
    expect(getAllPatchVersions()).toContain("12.2");
    expect(getStatsPatchVersions()).toContain("12.2");
  });

  it("공식 실험체 변경 수와 유형을 보존한다", () => {
    expect(getNotesByPatch("12.2")).toHaveLength(39);
    expect(getPatchSummary("12.2")).toEqual({
      patch: "12.2",
      totalChanges: 57,
      buffs: 34,
      nerfs: 22,
      reworks: 1,
      characterCount: 39,
    });
  });

  it("12.2b 핫픽스 실험체 변경을 누적한다", () => {
    expect(getCharacterPatchNote(90, "12.2")?.changes).toHaveLength(3);
    expect(getCharacterPatchNote(1, "12.2")?.changes).toHaveLength(4);
    expect(getCharacterPatchNote(89, "12.2")?.changes).toHaveLength(1);
  });

  it("무기별 상향과 하향 및 핫픽스가 함께 있는 재키 변경을 각각 기록한다", () => {
    expect(getCharacterPatchNote(1, "12.2")?.changes.map((change) => change.changeType)).toEqual([
      "nerf",
      "nerf",
      "buff",
      "nerf",
    ]);
  });
});

describe("12.3 patch notes", () => {
  it("12.3을 이전 패치 및 통계 후보로 유지한다", () => {
    expect(getAllPatchVersions()).toContain("12.3");
    expect(getStatsPatchVersions()).toContain("12.3");
  });

  it("공식 실험체 변경 수와 유형을 보존한다", () => {
    expect(getNotesByPatch("12.3")).toHaveLength(39);
    expect(getPatchSummary("12.3")).toEqual({
      patch: "12.3",
      totalChanges: 60,
      buffs: 37,
      nerfs: 23,
      reworks: 0,
      characterCount: 39,
    });
  });

  it("상향과 하향이 함께 있는 재키와 크레이버 변경을 각각 기록한다", () => {
    expect(getCharacterPatchNote(1, "12.3")?.changes.map((change) => change.changeType)).toEqual([
      "nerf",
      "nerf",
      "buff",
      "buff",
      "buff",
      "nerf",
      "nerf",
    ]);
    expect(getCharacterPatchNote(89, "12.3")?.changes.map((change) => change.changeType)).toEqual([
      "nerf",
      "buff",
      "buff",
      "nerf",
      "buff",
    ]);
  });
});

describe("12.4 patch notes", () => {
  it("12.4와 12.3 이력을 유지한다", () => {
    const versions = getAllPatchVersions();
    const index = versions.indexOf("12.4");
    expect(versions.slice(index, index + 2)).toEqual(["12.4", "12.3"]);
    expect(getStatsPatchVersions()).toContain("12.4");
    expect(getStatsPatchVersions()).toContain("12.3");
  });

  it("공식 실험체 35명의 변경 방향을 보존한다", () => {
    expect(getNotesByPatch("12.4")).toHaveLength(35);
    expect(getPatchSummary("12.4")).toEqual({
      patch: "12.4",
      totalChanges: 45,
      buffs: 24,
      nerfs: 21,
      reworks: 0,
      characterCount: 35,
    });
  });

  it("무기별 조정과 전체 VF 의수 개선을 혼합 변경으로 유지한다", () => {
    expect(
      getCharacterPatchNote(15, "12.4")?.changes.map((change) => [
        change.weaponMasteryCode,
        change.changeType,
      ])
    ).toEqual([
      [5, "nerf"],
      [6, "buff"],
    ]);
    expect(getCharacterPatchNote(44, "12.4")?.changes.map((change) => change.changeType)).toEqual([
      "nerf",
      "buff",
    ]);
    expect(getCharacterPatchNote(9, "12.4")?.changes[0].weaponMasteryCode).toBe(9);
  });

  it("시스템·특성·장비 변경과 공식 출처를 별도로 보존한다", () => {
    expect(PATCH_12_4_SOURCE).toContain("/news/3838");
    expect(PATCH_12_4_BALANCE_CONTEXT.map((section) => section.title)).toEqual([
      "맵·경제·무기 스킬",
      "특성",
      "무기",
      "방어구·강화",
    ]);
    expect(PATCH_12_4_BALANCE_CONTEXT.flatMap((section) => section.entries)).toHaveLength(43);
  });

  it("직접 조정 35명과 장비 간접 영향 조합의 무기별 예상 티어를 제공한다", () => {
    const forecasts = getPatchTierForecasts("12.4");
    const tierOrder = { D: 0, C: 1, B: 2, A: 3, S: 4 };
    const directCharacters = new Set(
      getNotesByPatch("12.4").map(({ characterCode }) => characterCode)
    );

    expect(getPatchTierForecastVersions()).toContain("12.4");
    expect(forecasts).toHaveLength(60);
    expect(directCharacters.size).toBe(35);
    expect(
      [...directCharacters].every((code) =>
        forecasts.some(({ characterCode }) => code === characterCode)
      )
    ).toBe(true);
    expect(
      new Set(forecasts.map(({ characterCode, weaponCode }) => `${characterCode}:${weaponCode}`))
        .size
    ).toBe(forecasts.length);
    const itemOnlyForecasts = forecasts.filter(({ characterCode, weaponCode }) => {
      const note = getCharacterPatchNote(characterCode, "12.4");
      return !note?.changes.some(
        (change) =>
          change.weaponMasteryCode === undefined || change.weaponMasteryCode === weaponCode
      );
    });
    expect(itemOnlyForecasts).toHaveLength(17);
    for (const { characterCode, weaponCode } of itemOnlyForecasts) {
      expect(get12_4ItemExposure(characterCode, weaponCode).length).toBeGreaterThan(0);
    }
    for (const forecast of forecasts) {
      expect(forecast.reason.length).toBeGreaterThan(20);
      expect(tierOrder[forecast.tierLow]).toBeLessThanOrEqual(tierOrder[forecast.tierMid]);
      expect(tierOrder[forecast.tierMid]).toBeLessThanOrEqual(tierOrder[forecast.tierHigh]);
      if (!directCharacters.has(forecast.characterCode)) {
        expect(
          get12_4ItemExposure(forecast.characterCode, forecast.weaponCode).length
        ).toBeGreaterThan(0);
      }
    }
  });

  it("실험체 직접 변경과 장비만의 간접 변경을 무기별로 구분한다", () => {
    expect(
      getCharacterTierForecasts("12.4", 9).map(({ weaponCode, currentTier, tierMid }) => [
        weaponCode,
        currentTier,
        tierMid,
      ])
    ).toEqual([
      [9, "C", "B"],
      [10, "A", "A"],
    ]);
    expect(getCharacterTierForecasts("12.4", 9)[1]?.reason).toContain(
      "권총 전용 R 상향은 적용되지"
    );
    expect(
      getCharacterTierForecasts("12.4", 15).map(({ weaponCode, tierMid }) => [weaponCode, tierMid])
    ).toEqual([
      [5, "B"],
      [6, "A"],
    ]);
    expect(getCharacterTierForecasts("12.4", 25).map(({ weaponCode }) => weaponCode)).toEqual([11]);
  });

  it("12.3 장비 사용률이 확인된 조합에만 관련 12.4 아이템 패치를 연결한다", () => {
    const linkedKeys = Object.keys(PATCH_12_4_ITEM_EXPOSURE);
    expect(linkedKeys.length).toBeGreaterThan(30);

    for (const key of linkedKeys) {
      const [characterCode, weaponCode] = key.split(":").map(Number);
      const exposure = get12_4ItemExposure(characterCode, weaponCode);
      const changes = getForecastItemChanges("12.4", characterCode, weaponCode);
      expect(changes).toHaveLength(exposure.length);
      for (const { pickRate } of exposure) {
        expect(pickRate).toBeGreaterThan(0);
        expect(pickRate).toBeLessThanOrEqual(100);
        expect(changes.some(({ target }) => target.includes(`12.3 사용 ${pickRate}%`))).toBe(true);
      }
    }

    expect(getForecastItemChanges("12.4", 25, 11).map(({ changeType }) => changeType)).toEqual([
      "buff",
      "nerf",
    ]);
    expect(getForecastItemChanges("12.4", 44, 25)[0]?.changeType).toBe("nerf");
    expect(getForecastItemChanges("12.4", 31, 7)[0]?.target).toContain("갤럭시 스텝");
    expect(getForecastItemChanges("12.4", 9, 9)).toHaveLength(1);
    expect(getForecastItemChanges("12.4", 9, 10)[0]?.target).toContain("화령장");
    expect(getForecastItemChanges("12.4", 62, 11)).toEqual([]);
    expect(
      Object.values(PATCH_12_4_ITEM_EXPOSURE)
        .flat()
        .map(({ itemCode }) => itemCode)
    ).not.toContain(205305);
    expect(
      Object.values(PATCH_12_4_ITEM_EXPOSURE)
        .flat()
        .map(({ itemCode }) => itemCode)
    ).not.toContain(705619);
  });
});

describe("12.5 patch notes", () => {
  it("최신 이력과 공식 실험체 33명의 직접 변경을 보존한다", () => {
    expect(getAllPatchVersions()).toContain("12.5");
    expect(getNotesByPatch("12.5")).toHaveLength(33);
    expect(getPatchSummary("12.5")).toEqual({
      patch: "12.5",
      totalChanges: 44,
      buffs: 25,
      nerfs: 19,
      reworks: 0,
      characterCount: 33,
    });
  });

  it("유키 두 무기와 쌍검 캐시의 변경 범위를 구분한다", () => {
    expect(
      getCharacterPatchNote(11, "12.5")?.changes.map((change) => change.weaponMasteryCode)
    ).toEqual([16, 18]);
    expect(getCharacterPatchNote(23, "12.5")?.changes[0].weaponMasteryCode).toBe(18);
    expect(getCharacterPatchNote(37, "12.5")?.changes[0].weaponMasteryCode).toBe(15);
  });

  it("특성·무기 스킬·장비와 공식 출처를 별도로 보존한다", () => {
    expect(PATCH_12_5_SOURCE).toContain("/news/3867");
    expect(PATCH_12_5_BALANCE_CONTEXT.map((section) => section.title)).toEqual([
      "매칭·특성",
      "무기 스킬·무기",
      "방어구",
    ]);
    expect(PATCH_12_5_BALANCE_CONTEXT.flatMap((section) => section.entries)).toHaveLength(17);
  });

  it("12.4 원본 통계를 기준으로 직접 변경 실험체의 무기별 사전 전망을 제공한다", () => {
    const forecasts = getPatchTierForecasts("12.5");
    const directCharacters = new Set(getNotesByPatch("12.5").map((note) => note.characterCode));
    expect(getPatchTierForecastVersions()).toContain("12.5");
    expect(forecasts).toHaveLength(66);
    expect(
      [...directCharacters].every((code) => forecasts.some((item) => item.characterCode === code))
    ).toBe(true);
    expect(forecasts.every((item) => item.reason.length > 20)).toBe(true);
    expect(new Set(forecasts.map((item) => `${item.characterCode}:${item.weaponCode}`)).size).toBe(
      forecasts.length
    );
    expect(prepatchStats.rows).toHaveLength(354);
  });

  it("장비의 양방향 변경과 무기별 채택률을 분리한다", () => {
    expect(get12_5ItemExposure(44, 25).map((item) => item.itemCode)).toEqual([
      131402, 131504, 705607,
    ]);
    expect(
      getForecastItemChanges("12.5", 9, 9)
        .filter((change) => change.target.includes("핏빛 망토"))
        .map((change) => change.changeType)
    ).toEqual(["nerf", "buff"]);
    expect(
      get12_5TraitExposure(67, 14).find((trait) => trait.traitCode === 7300301)?.pickRate
    ).toBe(98.1);
  });
});

describe("12.6 publication", () => {
  it("publishes notes and makes the analysis preview available", () => {
    expect(getAllPatchVersions()).toContain("12.6");
    expect(getNotesByPatch("12.6")).toHaveLength(28);
    expect(getStatsPatchVersions()).toContain("12.6");
    expect(getVisibleStatsPatchVersions()).toContain("12.6");
  });
  it("preserves weapon-specific scope and previous patch history", () => {
    expect(getCharacterPatchNote(90, "12.6")?.changes[0].weaponMasteryCode).toBe(11);
    expect(getCharacterPatchNote(26, "12.6")?.changes[0].weaponMasteryCode).toBe(9);
    expect(getCharacterPatchNote(84, "12.6")?.changes[0].weaponMasteryCode).toBe(18);
    expect(getCharacterPatchNote(91, "12.6")?.changes[0].valueSummary).toBe("1.2% → 1%");
  });

  it("covers every directly changed character with a 12.5 baseline", () => {
    const forecasts = getPatchTierForecasts("12.6");
    const directCharacters = new Set(getNotesByPatch("12.6").map((note) => note.characterCode));
    expect(getPatchTierForecastVersions()).toContain("12.6");
    expect(
      [...directCharacters].every((code) =>
        forecasts.some((forecast) => forecast.characterCode === code)
      )
    ).toBe(true);
    expect(forecasts.every((forecast) => forecast.reason.length > 20)).toBe(true);
    expect(prepatch126Stats.rows).toHaveLength(357);
    expect(get12_6ItemExposure(71, 14).find((item) => item.itemCode === 105407)?.pickRate).toBe(
      34.1
    );
  });

  it("uses the same 12.5 pre-patch tiers as character rankings", () => {
    const rankings = buildHomeMetaView(
      {
        patchVersion: "12.5",
        previousPatch: null,
        rows: prepatch126Stats.rows as HomeMetaStatRow[],
      },
      DEFAULT_HOME_TIER
    ).rankingData.rankings;
    const scores = computeMetaScores(rankings);
    const expected = new Map(
      rankings.map((row) => [
        `${row.characterNum}:${row.bestWeapon}`,
        assignTier(scores.get(getMetaRankingKey(row)) ?? 0),
      ])
    );
    const mismatches = getPatchTierForecasts("12.6")
      .filter(
        (forecast) =>
          expected.get(`${forecast.characterCode}:${forecast.weaponCode}`) !== forecast.currentTier
      )
      .map(
        (forecast) =>
          `${forecast.characterCode}:${forecast.weaponCode} ${forecast.currentTier}/${expected.get(`${forecast.characterCode}:${forecast.weaponCode}`)}`
      );
    expect(mismatches).toEqual([]);
  });
});

describe("12.7 publication", () => {
  it("publishes the official Lumia Island roster and weapon scopes", () => {
    expect(getAllPatchVersions()).toContain("12.7");
    expect(getNotesByPatch("12.7")).toHaveLength(26);
    expect(getStatsPatchVersions()).toContain("12.7");
    expect(getVisibleStatsPatchVersions()).toContain("12.7");
    expect(getCharacterPatchNote(2, "12.7")?.changes[0].weaponMasteryCode).toBe(10);
    expect(getCharacterPatchNote(84, "12.7")?.changes[0].weaponMasteryCode).toBe(18);
    expect(getCharacterPatchNote(66, "12.7")?.changes.map((change) => change.changeType)).toEqual([
      "buff",
      "nerf",
    ]);
  });

  it("covers every directly changed character with the 12.6 snapshot", () => {
    const forecasts = getPatchTierForecasts("12.7");
    const directCharacters = new Set(getNotesByPatch("12.7").map((note) => note.characterCode));
    expect(getPatchTierForecastVersions()).toContain("12.7");
    expect(
      [...directCharacters].every((code) => forecasts.some((item) => item.characterCode === code))
    ).toBe(true);
    expect(forecasts.every((item) => item.reason.length > 20)).toBe(true);
    expect(prepatch127Stats.rows).toHaveLength(357);
    expect(get12_7ItemExposure(66, 24).find((item) => item.itemCode === 202526)?.pickRate).toBe(
      39.9
    );
    expect(
      getForecastItemChanges("12.7", 66, 24).some((item) => item.target.includes("이단심판관"))
    ).toBe(true);
  });

  it("uses the same 12.6 pre-patch tiers as character rankings", () => {
    const rankings = buildHomeMetaView(
      {
        patchVersion: "12.6",
        previousPatch: null,
        rows: prepatch127Stats.rows as HomeMetaStatRow[],
      },
      DEFAULT_HOME_TIER
    ).rankingData.rankings;
    const scores = computeMetaScores(rankings);
    const expected = new Map(
      rankings.map((row) => [
        `${row.characterNum}:${row.bestWeapon}`,
        assignTier(scores.get(getMetaRankingKey(row)) ?? 0),
      ])
    );
    expect(
      getPatchTierForecasts("12.7").filter(
        (item) => expected.get(`${item.characterCode}:${item.weaponCode}`) !== item.currentTier
      )
    ).toEqual([]);
  });
});

describe("13.0–13.2 patch notes", () => {
  it("publishes the preseason notes while excluding 13.0 from stats", () => {
    expect(getAllPatchVersions().slice(0, 5)).toEqual(["13.3", "13.2", "13.1", "13.0", "12.7"]);
    expect(getStatsPatchVersions().slice(0, 4)).toEqual(["13.3", "13.2", "13.1", "12.7"]);
    expect(getVisibleStatsPatchVersions()).not.toContain("13.0");
    expect(
      getCharacterPatchHistory(22)
        .slice(0, 2)
        .map((note) => note.patch)
    ).toEqual(["13.2", "13.0"]);
  });

  it.each([
    ["13.0", 7, 11, 7, 4, 0],
    ["13.1", 9, 11, 6, 5, 0],
    ["13.2", 34, 60, 39, 18, 3],
  ])(
    "preserves the official %s Lumia Island balance changes",
    (patch, characterCount, totalChanges, buffs, nerfs, reworks) => {
      expect(getPatchSummary(patch)).toEqual({
        patch,
        characterCount,
        totalChanges,
        buffs,
        nerfs,
        reworks,
      });
    }
  );

  it("keeps weapon-specific changes scoped to the affected weapon", () => {
    expect(
      getCharacterPatchNote(81, "13.0")?.changes.map((change) => change.weaponMasteryCode)
    ).toEqual([9, undefined]);
    expect(getCharacterPatchNote(5, "13.1")?.changes[0].weaponMasteryCode).toBe(6);
    expect(
      getCharacterPatchNote(84, "13.2")?.changes.map((change) => change.weaponMasteryCode)
    ).toEqual([undefined, 18, 18]);
  });
});
