import characterBestWeapons from "@/../const/characterBestWeapons.json";
import { comparePerformanceTierStats } from "@/features/character/lib/tierScoring";
import type { TrioWeaponResult } from "@/features/synergy/components/synergy-detail/types";
import { getTrioWeaponBucketUrl } from "./trioStaticBuckets";
import { recommendationWeapon } from "./trioWeaponGrouping";
import {
  type CachedTrioWeaponTuple,
  parseTrioWeaponTupleBucket,
  trioWeaponTupleToResult,
} from "./trioWeaponTuple";

export interface PoolPick {
  charCode: number;
  weaponCode: number;
}
export type TeamPools = [PoolPick[], PoolPick[], PoolPick[]];
export interface TeamMetrics {
  totalGames: number;
  winRate: number;
  averageRP: number;
  averageRank: number;
  rankCounts: number[] | null;
  dayKills: number[] | null;
  traitVariants: TrioWeaponResult[];
}
export interface TeamAssignment {
  members: [PoolPick, PoolPick, PoolPick];
  key: string;
  metrics: TeamMetrics | null;
}
export type TeamSort =
  | "tierScore"
  | keyof Pick<TeamMetrics, "totalGames" | "winRate" | "averageRP" | "averageRank">;
export const pickKey = (pick: PoolPick) =>
  `${pick.charCode}:${recommendationWeapon(pick.charCode, pick.weaponCode)}`;
export const teamKey = (members: PoolPick[]) => members.map(pickKey).sort().join("|");

export function normalizePools(value: unknown, allowed: PoolPick[]): TeamPools {
  const valid = new Map(allowed.map((p) => [pickKey(p), p]));
  return [0, 1, 2].map((index) => {
    const pool = Array.isArray(value) ? value[index] : null;
    if (!Array.isArray(pool)) return [];
    const unique = new Map<string, PoolPick>();
    for (const item of pool) {
      if (!item || typeof item !== "object") continue;
      const found = valid.get(pickKey(item));
      if (found)
        unique.set(pickKey(found), { charCode: found.charCode, weaponCode: found.weaponCode });
    }
    return [...unique.values()];
  }) as TeamPools;
}

export function indexTeamMetrics(tuples: CachedTrioWeaponTuple[]): Map<string, TeamMetrics> {
  const seen = new Set<string>();
  const sums = new Map<
    string,
    {
      games: number;
      wins: number;
      rp: number;
      rankSum: number;
      rankCounts: number[] | null;
      dayKills: number[] | null;
      detailGames: number;
      variants: TrioWeaponResult[];
    }
  >();
  for (const tuple of tuples) {
    const [c1, w1, c2, w2, c3, w3, games, wins, rp, rankSum, rankCounts, dayKills] = tuple;
    const members = [
      { charCode: c1, weaponCode: w1 },
      { charCode: c2, weaponCode: w2 },
      { charCode: c3, weaponCode: w3 },
    ];
    const rawKey = members
      .map((m) => `${m.charCode}:${m.weaponCode}`)
      .sort()
      .join("|");
    if (seen.has(rawKey)) continue;
    seen.add(rawKey);
    const key = teamKey(members);
    const sum = sums.get(key) ?? {
      games: 0,
      wins: 0,
      rp: 0,
      rankSum: 0,
      rankCounts: null,
      dayKills: null,
      detailGames: 0,
      variants: [],
    };
    sum.games += games;
    sum.wins += wins;
    sum.rp += rp;
    sum.rankSum += rankSum;
    if (rankCounts && dayKills) {
      // Legacy games contribute to the totals, while detail averages use games with charts.
      const detailGames = rankCounts.reduce((total, count) => total + count, 0);
      sum.rankCounts = rankCounts.map((count, index) => (sum.rankCounts?.[index] ?? 0) + count);
      sum.dayKills = dayKills.map(
        (kills, index) => (sum.dayKills?.[index] ?? 0) + kills * detailGames
      );
      sum.detailGames += detailGames;
    }
    sum.variants.push(trioWeaponTupleToResult(tuple));
    sums.set(key, sum);
  }
  return new Map(
    [...sums]
      .filter(([, sum]) => sum.games > 0)
      .map(([key, sum]) => [
        key,
        {
          totalGames: sum.games,
          winRate: (sum.wins / sum.games) * 100,
          averageRP: sum.rp / sum.games / 3,
          averageRank: sum.rankSum / sum.games,
          rankCounts: sum.rankCounts,
          dayKills:
            sum.dayKills && sum.detailGames > 0
              ? sum.dayKills.map((kills) => kills / sum.detailGames)
              : null,
          traitVariants: sum.variants,
        },
      ])
  );
}

export function buildTeamAssignments(
  pools: TeamPools,
  metrics: Map<string, TeamMetrics>
): TeamAssignment[] {
  const result: TeamAssignment[] = [];
  for (const a of pools[0])
    for (const b of pools[1]) {
      if (a.charCode === b.charCode) continue;
      for (const c of pools[2]) {
        if (a.charCode === c.charCode || b.charCode === c.charCode) continue;
        const members: TeamAssignment["members"] = [a, b, c];
        result.push({
          members,
          key: members.map(pickKey).join("|"),
          metrics: metrics.get(teamKey(members)) ?? null,
        });
      }
    }
  return result;
}

export function sortTeamAssignments(rows: TeamAssignment[], sort: TeamSort): TeamAssignment[] {
  return [...rows].sort((a, b) => {
    if (!a.metrics || !b.metrics)
      return Number(!!b.metrics) - Number(!!a.metrics) || a.key.localeCompare(b.key);
    if (sort === "tierScore") {
      return comparePerformanceTierStats(a.metrics, b.metrics) || a.key.localeCompare(b.key);
    }
    return (
      (sort === "averageRank"
        ? a.metrics[sort] - b.metrics[sort]
        : b.metrics[sort] - a.metrics[sort]) ||
      b.metrics.totalGames - a.metrics.totalGames ||
      a.key.localeCompare(b.key)
    );
  });
}

/** Fetch every bucket for the cheapest player's pool, without a top-N cutoff. */
export async function loadTeamMetrics(pools: TeamPools, signal: AbortSignal) {
  const weapons = characterBestWeapons as Record<string, { weaponCode: number }[]>;
  const expanded = pools.map((pool) =>
    pool.flatMap((p) =>
      p.weaponCode > 0
        ? [p]
        : (weapons[String(p.charCode)] ?? []).map((w) => ({
            charCode: p.charCode,
            weaponCode: w.weaponCode,
          }))
    )
  );
  const anchors = expanded.sort((a, b) => a.length - b.length)[0]!;
  const tuples: CachedTrioWeaponTuple[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, anchors.length) }, async () => {
      while (next < anchors.length) {
        const pick = anchors[next++]!;
        const response = await fetch(getTrioWeaponBucketUrl(pick.charCode, pick.weaponCode), {
          signal,
        });
        if (!response.ok) throw new Error("team_stats_unavailable");
        tuples.push(...parseTrioWeaponTupleBucket(await response.json()).items);
      }
    })
  );
  return indexTeamMetrics(tuples);
}
