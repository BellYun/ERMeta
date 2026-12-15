import type { SnapshotStatRow } from "@/features/season-recap/lib/seasonSnapshot";

// Synthetic tier counts keep patch comparisons independent of published snapshot files.
const samples: Record<string, [number, number, number]> = {
  "13.3": [187_743, 114_258, 54_466],
  "13.2": [500_000, 200_000, 92_185],
  "12.7": [1_000_000, 500_000, 100_921],
};

export async function readSnapshotStatRows(patchVersion: string): Promise<SnapshotStatRow[]> {
  const counts = samples[patchVersion];
  if (!counts) throw new Error(`Unexpected patch: ${patchVersion}`);
  return ["DIAMOND", "METEORITE", "MITHRIL", "IN1000"].map((tier, index) => ({
    patchVersion,
    characterNum: 1,
    bestWeapon: 16,
    tier,
    totalGames: counts[index] ?? 1_000,
    totalWins: 100,
    totalTop3: 300,
    totalRP: 2_000,
    averageRank: 4,
  }));
}
