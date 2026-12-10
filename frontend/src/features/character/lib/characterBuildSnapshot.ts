import itemGradeMap from "@/../const/itemGradeMap.json";
import weaponItemTypeMap from "@/../const/weaponItemTypeMap.json";
import type { CharacterSkillBuildResult } from "@/app/api/builds/skills/route";
import {
  aggregateSkillOrderChoices,
  aggregateTacticalSkillChoices,
} from "@/features/character/lib/characterBuildChoices";
import { buildEquipmentStats, type BuildSummary } from "@/features/character/lib/equipmentStats";
import { expandCumulativeTier } from "@/features/character/lib/tier";
import { buildTraitMainGroups } from "@/features/character/lib/traitBuildStats";
import { isPublicStatsPatchVersion } from "@/features/patches/lib/publicPatchVersion";
import { fetchSeasonSnapshot } from "@/features/season-recap/lib/seasonSnapshot";
import { getAverageRP, getFixedEntryCost } from "@/features/synergy/lib/rpMetric";

interface BuildSelection {
  characterCode: number;
  patchVersion: string;
  tier: string;
  bestWeapon?: number | null;
  mainCore?: number | null;
  completeOnly?: boolean;
}

export interface BuildRecommendation {
  equipment: BuildSummary | null;
  equipmentFallback?: boolean;
  traits: (number | null)[] | null;
  traitStats?: { totalGames: number; winRate: number } | null;
  rank?: number;
  share?: number;
  mainCore?: number;
}

export interface TraitPresetStats {
  mainCore: number;
  totalGames: number;
  pickRate: number;
  winRate: number;
}

const EQUIPMENT_SLOTS = ["weapon", "chest", "head", "arm", "leg"] as const;
const COMPLETED_GRADES = new Set(["Epic", "Legend", "Mythic"]);

type EquipmentTuple = [
  string,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number,
  number,
  number,
  number,
];

type TraitTuple = [
  string,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number,
  number,
];

interface SkillSnapshot {
  orders: [string, number | null, number | null, number[], number, number, number][];
  tactical: [string, number | null, number | null, number, number, number, number][];
}

function readBuildSnapshot<T>(
  kind: "equipment" | "traits" | "skills",
  { patchVersion, characterCode }: BuildSelection,
  signal?: AbortSignal
): Promise<T | null> {
  if (
    !isPublicStatsPatchVersion(patchVersion) ||
    !Number.isSafeInteger(characterCode) ||
    characterCode <= 0
  ) {
    return Promise.resolve(null);
  }
  return fetchSeasonSnapshot<T>(
    "builds/" + kind + "/" + patchVersion + "-" + characterCode + ".json.gz",
    signal
  );
}

export async function loadSnapshotEquipment(selection: BuildSelection, signal?: AbortSignal) {
  const rows = (await readBuildSnapshot<EquipmentTuple[]>("equipment", selection, signal)) ?? [];
  return snapshotEquipmentStats(rows, selection);
}

function snapshotEquipmentStats(rows: EquipmentTuple[], selection: BuildSelection) {
  const { tier, patchVersion, bestWeapon, mainCore } = selection;
  const tiers = new Set(expandCumulativeTier(tier));
  return buildEquipmentStats(
    rows
      .filter(
        (row) =>
          tiers.has(row[0]) &&
          (mainCore == null || mainCore === row[1]) &&
          (bestWeapon == null ||
            (row[2] != null &&
              weaponItemTypeMap[String(row[2]) as keyof typeof weaponItemTypeMap] ===
                bestWeapon)) &&
          (!selection.completeOnly ||
            row
              .slice(2, 7)
              .every(
                (code) =>
                  typeof code === "number" &&
                  COMPLETED_GRADES.has(itemGradeMap[String(code) as keyof typeof itemGradeMap])
              ))
      )
      .map(
        ([, mainCore, weapon, chest, head, arm, leg, totalGames, totalWins, rankSum, totalRP]) => ({
          mainCore,
          weapon,
          chest,
          head,
          arm,
          leg,
          totalGames,
          totalWins,
          rankSum,
          totalRP,
        })
      ),
    {
      patchVersion,
      tier,
      bestWeapon: bestWeapon ?? null,
      legendOnly: false,
      itemGrades: itemGradeMap,
      weaponItemTypes: weaponItemTypeMap,
    }
  );
}

/** Reuse static aggregates; recommend a recorded trait set, never a mix of marginal choices. */
export async function loadSnapshotBuildRecommendation(
  selection: BuildSelection,
  signal?: AbortSignal
): Promise<BuildRecommendation> {
  const [equipmentRows, traitRows] = await Promise.all([
    readBuildSnapshot<EquipmentTuple[]>("equipment", selection, signal),
    readBuildSnapshot<TraitTuple[]>("traits", selection, signal),
  ]);
  const equipmentSelection = { ...selection, completeOnly: true };
  const equipmentData = snapshotEquipmentStats(equipmentRows ?? [], equipmentSelection);
  // Match the detailed build table: highest RP among the most sampled complete builds.
  const equipment =
    equipmentData.topBuilds
      .filter((build) => EQUIPMENT_SLOTS.every((slot) => build[slot] != null))
      .toSorted((a, b) => b.averageRP - a.averageRP)[0] ?? null;
  const mainCore = selection.mainCore ?? equipment?.mainCore;
  const tiers = new Set(expandCumulativeTier(selection.tier));
  const sets = new Map<string, { traits: (number | null)[]; games: number; wins: number }>();
  for (const [tier, weapon, core, sub1, sub2, option1, option2, games, wins] of traitRows ?? []) {
    if (
      !tiers.has(tier) ||
      (selection.bestWeapon != null && weapon !== selection.bestWeapon) ||
      (mainCore != null && core !== mainCore) ||
      core == null ||
      games <= 0
    )
      continue;
    const traits = [core, sub1, sub2, option1, option2];
    const key = traits.join("|");
    const existing = sets.get(key);
    if (existing) {
      existing.games += games;
      existing.wins += wins;
    } else sets.set(key, { traits, games, wins });
  }
  const selectedSet = [...sets.values()].sort((a, b) => b.games - a.games)[0];
  return {
    equipment,
    traits: selectedSet?.traits ?? null,
    traitStats: selectedSet
      ? { totalGames: selectedSet.games, winRate: (selectedSet.wins / selectedSet.games) * 100 }
      : null,
  };
}

/** Recommend top N (default 2) distinct build presets for the cheat sheet */
export async function loadSnapshotBuildRecommendations(
  selection: BuildSelection,
  limit: number = 2,
  signal?: AbortSignal
): Promise<BuildRecommendation[]> {
  const [equipmentRows, traitRows] = await Promise.all([
    readBuildSnapshot<EquipmentTuple[]>("equipment", selection, signal),
    readBuildSnapshot<TraitTuple[]>("traits", selection, signal),
  ]);
  const tiers = new Set(expandCumulativeTier(selection.tier));

  // 1. 해당 무기군의 특성들을 mainCore별로 집계
  const coreStats = new Map<number, { games: number; wins: number }>();
  let totalTraitGames = 0;
  for (const [tier, weapon, core, , , , , games, wins] of traitRows ?? []) {
    if (
      !tiers.has(tier) ||
      (selection.bestWeapon != null && weapon !== selection.bestWeapon) ||
      core == null ||
      games <= 0
    )
      continue;
    totalTraitGames += games;
    const prev = coreStats.get(core) ?? { games: 0, wins: 0 };
    coreStats.set(core, { games: prev.games + games, wins: prev.wins + wins });
  }

  const sortedCores = [...coreStats.entries()]
    .sort((a, b) => b[1].games - a[1].games)
    .slice(0, limit);

  if (sortedCores.length === 0) {
    const single = await loadSnapshotBuildRecommendation(selection, signal);
    return single.equipment || single.traits ? [{ ...single, rank: 1 }] : [];
  }

  const results: BuildRecommendation[] = [];
  for (let i = 0; i < sortedCores.length; i++) {
    const [coreCode, { games, wins }] = sortedCores[i];
    const coreSelection = { ...selection, mainCore: coreCode };
    const equipmentSelection = { ...coreSelection, completeOnly: true };
    const equipmentData = snapshotEquipmentStats(equipmentRows ?? [], equipmentSelection);
    let equipment =
      equipmentData.topBuilds
        .filter((build) => EQUIPMENT_SLOTS.every((slot) => build[slot] != null))
        .toSorted((a, b) => b.averageRP - a.averageRP)[0] ?? null;
    const equipmentFallback = equipment == null;
    if (equipmentFallback) {
      equipment =
        snapshotEquipmentStats(equipmentRows ?? [], { ...equipmentSelection, mainCore: null })
          .topBuilds[0] ?? null;
    }

    const sets = new Map<string, { traits: (number | null)[]; games: number; wins: number }>();
    for (const [tier, weapon, core, sub1, sub2, option1, option2, tGames, tWins] of traitRows ??
      []) {
      if (
        !tiers.has(tier) ||
        (selection.bestWeapon != null && weapon !== selection.bestWeapon) ||
        core !== coreCode ||
        tGames <= 0
      )
        continue;
      const traits = [core, sub1, sub2, option1, option2];
      const key = traits.join("|");
      const existing = sets.get(key);
      if (existing) {
        existing.games += tGames;
        existing.wins += tWins;
      } else sets.set(key, { traits, games: tGames, wins: tWins });
    }
    const selectedSet = [...sets.values()].sort((a, b) => b.games - a.games)[0];
    const pickRate = totalTraitGames > 0 ? (games / totalTraitGames) * 100 : 0;
    const winRate = games > 0 ? (wins / games) * 100 : 0;

    results.push({
      equipment,
      ...(equipmentFallback && equipment ? { equipmentFallback: true } : {}),
      traits: selectedSet?.traits ?? null,
      traitStats: { totalGames: games, winRate },
      rank: i + 1,
      share: pickRate,
      mainCore: coreCode,
    });
  }

  return results;
}

/** All core metrics share the same weapon/tier denominator, including cumulative tiers. */
export async function loadSnapshotTraitPresets(
  selection: BuildSelection,
  signal?: AbortSignal
): Promise<TraitPresetStats[]> {
  const rows = (await readBuildSnapshot<TraitTuple[]>("traits", selection, signal)) ?? [];
  const tiers = new Set(expandCumulativeTier(selection.tier));
  const cores = new Map<number, { games: number; wins: number }>();
  let totalGames = 0;
  for (const [tier, weapon, core, , , , , games, wins] of rows) {
    if (
      !tiers.has(tier) ||
      (selection.bestWeapon != null && weapon !== selection.bestWeapon) ||
      core == null ||
      games <= 0
    )
      continue;
    totalGames += games;
    const previous = cores.get(core) ?? { games: 0, wins: 0 };
    cores.set(core, { games: previous.games + games, wins: previous.wins + wins });
  }
  return [...cores].map(([mainCore, { games, wins }]) => ({
    mainCore,
    totalGames: games,
    pickRate: (games / totalGames) * 100,
    winRate: (wins / games) * 100,
  }));
}

export async function loadSnapshotTraits(selection: BuildSelection, signal?: AbortSignal) {
  const tiers = new Set(expandCumulativeTier(selection.tier));
  const rows = (await readBuildSnapshot<TraitTuple[]>("traits", selection, signal)) ?? [];
  return {
    builds: buildTraitMainGroups(
      rows
        .filter(
          (row) =>
            tiers.has(row[0]) &&
            (selection.bestWeapon == null || selection.bestWeapon === row[1]) &&
            (selection.mainCore == null || selection.mainCore === row[2])
        )
        .slice(0, 1000)
        .map(([, , mainCore, sub1, sub2, optionTrait1, optionTrait2, totalGames, totalWins]) => ({
          mainCore,
          sub1,
          sub2,
          optionTrait1,
          optionTrait2,
          totalGames,
          totalWins,
        }))
    ),
  };
}

export async function loadSnapshotCoreRpMap(
  selection: BuildSelection,
  signal?: AbortSignal
): Promise<Record<number, number>> {
  const rows = (await readBuildSnapshot<EquipmentTuple[]>("equipment", selection, signal)) ?? [];
  const tiers = new Set(expandCumulativeTier(selection.tier));
  const coreStats = new Map<number, { games: number; rpSum: number }>();

  for (const row of rows) {
    const [rowTier, mainCore, weapon, , , , , games, , , totalRP] = row;
    if (!tiers.has(rowTier) || mainCore == null || games <= 0) continue;
    if (
      selection.bestWeapon != null &&
      weapon != null &&
      weaponItemTypeMap[String(weapon) as keyof typeof weaponItemTypeMap] !== selection.bestWeapon
    ) {
      continue;
    }

    const prev = coreStats.get(mainCore) ?? { games: 0, rpSum: 0 };
    coreStats.set(mainCore, { games: prev.games + games, rpSum: prev.rpSum + totalRP });
  }

  const result: Record<number, number> = {};
  for (const [core, { games, rpSum }] of coreStats.entries()) {
    result[core] = getAverageRP(rpSum, games, selection.patchVersion, selection.tier);
  }
  return result;
}

export async function loadSnapshotSkills(
  selection: BuildSelection,
  signal?: AbortSignal
): Promise<CharacterSkillBuildResult> {
  const { tier, patchVersion, characterCode, bestWeapon, mainCore } = selection;
  const snapshot = await readBuildSnapshot<SkillSnapshot>("skills", selection, signal);
  if (!snapshot) return { skillOrders: [], tacticalSkills: [] };

  const tiers = new Set(expandCumulativeTier(tier));
  const matches = ([rowTier, weapon]: [string, number | null, ...unknown[]]) =>
    tiers.has(rowTier) && (bestWeapon == null || bestWeapon <= 0 || weapon === bestWeapon);
  const entryCost = getFixedEntryCost(patchVersion, tier);
  const skillOrders = aggregateSkillOrderChoices(
    snapshot.orders
      .filter((row) => matches(row) && (mainCore == null || mainCore <= 0 || row[2] === mainCore))
      .slice(0, 1000)
      .map(([, best_weapon, , skill_order, total_games, total_wins, total_rp]) => ({
        best_weapon,
        skill_order,
        total_games,
        total_wins,
        total_rp,
      })),
    5,
    characterCode
  );
  const tacticalSkills = aggregateTacticalSkillChoices(
    snapshot.tactical
      .filter(matches)
      .sort((left, right) => right[3] - left[3])
      .slice(0, 100)
      .map(([, , tactical_skill_group, total_games, total_wins, total_rank_sum, total_rp]) => ({
        tactical_skill_group,
        total_games,
        total_wins,
        total_rank_sum,
        total_rp,
      }))
  );
  if (entryCost <= 0) return { skillOrders, tacticalSkills };
  return {
    skillOrders: skillOrders.map((choice) => ({
      ...choice,
      averageRP: choice.averageRP - entryCost,
    })),
    tacticalSkills: tacticalSkills.map((choice) => ({
      ...choice,
      averageRP: choice.averageRP - entryCost,
    })),
  };
}
