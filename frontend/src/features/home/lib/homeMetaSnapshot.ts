import { STATS_EXCLUDED_PATCHES } from "@/data/patch-notes";
import {
  HOME_BASE_TIERS,
  HOME_META_COMPARISON_PATCH,
  HOME_META_TARGET_PATCH,
  type HomeBaseTier,
  type HomeMetaStats,
} from "@/features/home/lib/homeMetaShared";
import {
  fetchRemoteSnapshotPointer,
  fetchSnapshotStatRows,
  seasonSnapshot,
  type SnapshotPointer,
  type SnapshotStatRow,
} from "@/features/season-recap/lib/seasonSnapshot";

export async function loadHomeMetaSnapshot(
  patchVersion: string,
  snapshot?: SnapshotPointer | null,
  readLocalRows?: (patch: string) => Promise<SnapshotStatRow[]>
): Promise<HomeMetaStats> {
  const pointer = snapshot === undefined ? await fetchRemoteSnapshotPointer() : snapshot;
  const versions = pointer?.statsPatches ?? seasonSnapshot.statsPatches;
  const index = versions.indexOf(patchVersion);
  const previousPatch =
    patchVersion === HOME_META_TARGET_PATCH
      ? HOME_META_COMPARISON_PATCH
      : index >= 0
        ? (versions.slice(index + 1).find((version) => !STATS_EXCLUDED_PATCHES.has(version)) ??
          null)
        : null;
  const [current, previous] = await Promise.all([
    fetchSnapshotStatRows(patchVersion, pointer, readLocalRows),
    previousPatch
      ? fetchSnapshotStatRows(previousPatch, pointer, readLocalRows)
      : Promise.resolve([]),
  ]);
  return buildHomeMetaStats(patchVersion, previousPatch, current, previous);
}

export function buildHomeMetaStats(
  patchVersion: string,
  previousPatch: string | null,
  current: SnapshotStatRow[],
  previous: SnapshotStatRow[]
): HomeMetaStats {
  const isBaseTier = (tier: string): tier is HomeBaseTier =>
    (HOME_BASE_TIERS as string[]).includes(tier);
  const rows = [...current, ...previous].flatMap((row) =>
    isBaseTier(row.tier) ? [{ ...row, tier: row.tier, bestWeapon: row.bestWeapon ?? 0 }] : []
  );

  return {
    patchVersion,
    previousPatch,
    collectedGames: current.reduce(
      (total, row) => total + (isBaseTier(row.tier) ? row.totalGames : 0),
      0
    ),
    rows,
  };
}
