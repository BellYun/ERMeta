import { isWeaponAgnosticCharacter } from "@/features/character/lib/characterMap";
import type { GroupedCombo } from "@/features/synergy/components/synergy-detail/ComboWeaponCard";
import type { TrioWeaponResult } from "@/features/synergy/components/synergy-detail/types";

export function recommendationWeapon(characterCode: number, weaponCode: number): number {
  return isWeaponAgnosticCharacter(characterCode) ? 0 : weaponCode;
}

type TrioMembers = Pick<
  GroupedCombo,
  "character1" | "character2" | "character3" | "weaponType1" | "weaponType2" | "weaponType3"
>;

export function isFocusPoolCombo(
  group: TrioMembers,
  selectedCharCodes: number[],
  focus: { charCode: number; weaponCode: number }[]
) {
  if (focus.length === 0 || selectedCharCodes.length === 0) return false;
  const matchesPick = (charCode: number, weaponCode: number) =>
    !selectedCharCodes.includes(charCode) &&
    focus.some(
      (entry) =>
        entry.charCode === charCode &&
        (entry.weaponCode === 0 ||
          entry.weaponCode === weaponCode ||
          isWeaponAgnosticCharacter(charCode))
    );

  return (
    matchesPick(group.character1, group.weaponType1) ||
    matchesPick(group.character2, group.weaponType2) ||
    matchesPick(group.character3, group.weaponType3)
  );
}

export function prioritizeFocusGroups<T>(
  groups: T[],
  matchesPool: (group: T) => boolean,
  focusOnly: boolean
): T[] {
  if (focusOnly) return groups.filter(matchesPool);

  const matches: T[] = [];
  const rest: T[] = [];
  for (const group of groups) {
    (matchesPool(group) ? matches : rest).push(group);
  }
  return [...matches, ...rest];
}

interface WeightedGroup {
  representative: TrioWeaponResult;
  totalGames: number;
  totalWins: number;
  totalRP: number;
  rankSum: number;
  rankCountsSum?: number[];
  dayKillsSum?: number[];
  dayKillsGames: number;
  variants: TrioWeaponResult[];
}

function addRow(group: WeightedGroup, row: TrioWeaponResult) {
  const games = row.totalGames;
  group.totalGames += games;
  group.totalWins += (row.winRate * games) / 100;
  group.totalRP += row.averageRP * games * 3;
  group.rankSum += row.averageRank * games;
  if (row.rankCounts) {
    const previous = group.rankCountsSum;
    group.rankCountsSum = row.rankCounts.map((count, index) => (previous?.[index] ?? 0) + count);
  }
  if (row.dayKills) {
    const detailGames = row.rankCounts?.reduce((sum, count) => sum + count, 0) ?? games;
    const previous = group.dayKillsSum;
    group.dayKillsGames += detailGames;
    group.dayKillsSum = row.dayKills.map(
      (kills, index) => (previous?.[index] ?? 0) + kills * detailGames
    );
  }
  group.variants.push(row);
}

function makeGroup(row: TrioWeaponResult): WeightedGroup {
  const group: WeightedGroup = {
    representative: row,
    totalGames: 0,
    totalWins: 0,
    totalRP: 0,
    rankSum: 0,
    dayKillsGames: 0,
    variants: [],
  };
  addRow(group, row);
  return group;
}

function aggregate(group: WeightedGroup): TrioWeaponResult {
  const row = group.representative;
  const games = group.totalGames;
  const { dayKillsSum, dayKillsGames } = group;
  return {
    ...row,
    weaponType1: recommendationWeapon(row.character1, row.weaponType1),
    weaponType2: recommendationWeapon(row.character2, row.weaponType2),
    weaponType3: recommendationWeapon(row.character3, row.weaponType3),
    totalGames: games,
    winRate: games > 0 ? (group.totalWins / games) * 100 : 0,
    averageRP: games > 0 ? group.totalRP / games / 3 : 0,
    averageRank: games > 0 ? group.rankSum / games : 0,
    rankCounts: group.rankCountsSum ?? null,
    dayKills:
      dayKillsSum && dayKillsGames > 0 ? dayKillsSum.map((kills) => kills / dayKillsGames) : null,
  };
}

/** 무기 무관 실험체는 모든 무기를 한 추천 카드로 합산한다. */
export function groupTrioWeaponResults(results: TrioWeaponResult[]): GroupedCombo[] {
  const groups = new Map<string, WeightedGroup>();
  for (const row of results) {
    const key = [
      `${row.character1}:${recommendationWeapon(row.character1, row.weaponType1)}`,
      `${row.character2}:${recommendationWeapon(row.character2, row.weaponType2)}`,
      `${row.character3}:${recommendationWeapon(row.character3, row.weaponType3)}`,
    ].join("-");
    const group = groups.get(key);
    if (group) addRow(group, row);
    else groups.set(key, makeGroup(row));
  }

  return Array.from(groups.values(), (group) => ({
    ...aggregate(group),
    // 상세 조회에는 원래 무기 코드가 필요하므로 원본 row를 보존한다.
    traitVariants: group.variants,
  }));
}

/** 펼친 카드에서는 무기만 다른 동일 메인 특성 조합도 한 행으로 합산한다. */
export function groupTrioCoreVariants(results: TrioWeaponResult[]): TrioWeaponResult[] {
  const groups = new Map<string, WeightedGroup>();
  for (const row of results) {
    const key = [row.mainCore1 ?? 0, row.mainCore2 ?? 0, row.mainCore3 ?? 0].join(":");
    const group = groups.get(key);
    if (group) addRow(group, row);
    else groups.set(key, makeGroup(row));
  }
  return Array.from(groups.values(), aggregate);
}
