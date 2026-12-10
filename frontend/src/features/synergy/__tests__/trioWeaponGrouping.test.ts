import { describe, expect, it } from "vitest";
import type { TrioWeaponResult } from "@/features/synergy/components/synergy-detail/types";
import {
  groupTrioCoreVariants,
  groupTrioWeaponResults,
  isFocusPoolCombo,
  prioritizeFocusGroups,
} from "@/features/synergy/lib/trioWeaponGrouping";

function result(alexWeapon: number, games: number, wins: number, rp: number): TrioWeaponResult {
  return {
    character1: 1,
    weaponType1: 15,
    character2: 27,
    weaponType2: alexWeapon,
    character3: 40,
    weaponType3: 7,
    mainCore1: null,
    mainCore2: null,
    mainCore3: null,
    totalGames: games,
    winRate: (wins / games) * 100,
    averageRP: rp,
    averageRank: 2,
  };
}

describe("trio weapon recommendation grouping", () => {
  it("combines Alex weapons with game weighted metrics and keeps exact source rows", () => {
    const tonfa = {
      ...result(2, 10, 2, 30),
      rankCounts: [2, 4, 2, 2, 0, 0, 0, 0],
      dayKills: [3, 2, 1, 0],
    };
    const pistol = {
      ...result(9, 30, 9, 50),
      rankCounts: [9, 7, 6, 5, 0, 0, 2, 1],
      dayKills: [1, 2, 3, 1],
    };
    const differentPartnerWeapon = { ...result(16, 5, 1, 20), weaponType3: 8 };
    const groups = groupTrioWeaponResults([tonfa, pistol, differentPartnerWeapon]);

    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({
      character2: 27,
      weaponType2: 0,
      totalGames: 40,
      averageRP: 45,
      averageRank: 2,
      rankCounts: [11, 11, 8, 7, 0, 0, 2, 1],
      dayKills: [1.5, 2, 2.5, 0.75],
      traitVariants: [tonfa, pistol],
    });
    expect(groups[0].winRate).toBeCloseTo(27.5);
    expect(groups[1]).toMatchObject({ weaponType3: 8, rankCounts: null, dayKills: null });
  });

  it("weights day kills by patch detail samples without diluting them with legacy games", () => {
    const tonfa = {
      ...result(2, 100, 20, 30),
      rankCounts: [1, 1, 0, 0, 0, 0, 0, 0],
      dayKills: [3, 2, 1, 0],
    };
    const pistol = {
      ...result(9, 30, 9, 50),
      rankCounts: [2, 3, 0, 0, 0, 0, 0, 1],
      dayKills: [1, 2, 3, 1],
    };
    const legacy = result(16, 70, 7, 20);

    const [group] = groupTrioWeaponResults([tonfa, pistol, legacy]);

    expect(group).toMatchObject({
      totalGames: 200,
      rankCounts: [3, 4, 0, 0, 0, 0, 0, 1],
      dayKills: [1.5, 2, 2.5, 0.75],
    });
  });

  it("uses row games for day kills when the row has no rank counts", () => {
    const dayKillsOnly = { ...result(2, 5, 1, 30), dayKills: [1, 2, 3, 4] };
    const rankCountsOnly = { ...result(9, 30, 9, 50), rankCounts: [1, 1, 0, 0, 0, 0, 0, 0] };
    const [group] = groupTrioWeaponResults([dayKillsOnly, rankCountsOnly]);

    expect(group.dayKills).toEqual(dayKillsOnly.dayKills);
    expect(group.rankCounts).toEqual(rankCountsOnly.rankCounts);
  });

  it("combines identical core builds across Alex weapons", () => {
    const tonfa = { ...result(2, 10, 2, 30), mainCore2: 7001 };
    const pistol = { ...result(9, 30, 9, 50), mainCore2: 7001 };
    const otherCore = { ...result(16, 5, 1, 20), mainCore2: 7002 };

    const variants = groupTrioCoreVariants([tonfa, pistol, otherCore]);
    expect(variants).toMatchObject([
      { weaponType2: 0, mainCore2: 7001, totalGames: 40, averageRP: 45 },
      { weaponType2: 0, mainCore2: 7002, totalGames: 5 },
    ]);
    expect(variants[0].winRate).toBeCloseTo(27.5);
  });
});

describe("trio weapon pool filtering", () => {
  it("prioritizes or filters by the recommended character and weapon, ignoring chosen allies", () => {
    const match = result(2, 10, 2, 30);
    const wrongWeapon = { ...match, weaponType3: 8 };
    const otherPick = { ...match, character3: 42 };
    const groups = [wrongWeapon, match, otherPick];
    const focus = [
      { charCode: 1, weaponCode: 15 },
      { charCode: 27, weaponCode: 0 },
      { charCode: 40, weaponCode: 7 },
    ];
    const matches = (group: TrioWeaponResult) => isFocusPoolCombo(group, [1, 27], focus);

    expect(prioritizeFocusGroups(groups, matches, false)).toEqual([match, wrongWeapon, otherPick]);
    expect(prioritizeFocusGroups(groups, matches, true)).toEqual([match]);
    expect(prioritizeFocusGroups([wrongWeapon, otherPick], matches, true)).toEqual([]);
  });

  it("matches all-weapons pool entries and weapon-agnostic recommendations", () => {
    const group = result(0, 10, 2, 30);
    expect(isFocusPoolCombo(group, [1, 27], [{ charCode: 40, weaponCode: 0 }])).toBe(true);
    expect(isFocusPoolCombo(group, [1, 40], [{ charCode: 27, weaponCode: 16 }])).toBe(true);
  });
});
