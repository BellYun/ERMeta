import { unstable_cache } from "next/cache";
import { getVisibleStatsPatchVersions, isVisibleStatsPatchVersion } from "@/data/patch-notes";
import {
  filterReadyStatsPatchVersions,
  HOME_BASE_TIERS,
  HOME_META_TARGET_PATCH,
} from "@/features/home/lib/homeMetaShared";
import {
  comparePatchVersionsDescending,
  MAX_PUBLIC_PATCH_VERSION,
} from "@/features/patches/lib/publicPatchVersion";
import {
  bundledSeasonSnapshot,
  fetchSnapshotStatRows,
  seasonSnapshot,
  type SnapshotPointer,
} from "@/features/season-recap/lib/seasonSnapshot";
import { readSnapshotStatRows } from "@/features/season-recap/lib/server/seasonSnapshot";

async function fetchPatches(pointer: SnapshotPointer | null = null): Promise<string[]> {
  const statsPatches = new Set(pointer?.statsPatches ?? seasonSnapshot.statsPatches);
  if (bundledSeasonSnapshot.statsPatches.includes(HOME_META_TARGET_PATCH)) {
    statsPatches.add(HOME_META_TARGET_PATCH);
  }
  const patches = seasonSnapshot.patches
    .filter((patch) => patch.isActive)
    .map((patch) => patch.version)
    .filter(isVisibleStatsPatchVersion);
  const rows = statsPatches.has(HOME_META_TARGET_PATCH)
    ? await fetchSnapshotStatRows(HOME_META_TARGET_PATCH, pointer, readSnapshotStatRows)
    : [];
  const collectedGames = rows.reduce(
    (sum, row) => sum + ((HOME_BASE_TIERS as string[]).includes(row.tier) ? row.totalGames : 0),
    0
  );
  return filterReadyStatsPatchVersions(
    Array.from(new Set([...getVisibleStatsPatchVersions(), ...patches]))
      .filter((patch) => statsPatches.has(patch))
      .sort(comparePatchVersionsDescending),
    collectedGames
  );
}

const getBundledPatches = unstable_cache(
  fetchPatches,
  [
    "public-patches",
    process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
    MAX_PUBLIC_PATCH_VERSION,
    seasonSnapshot.version,
  ],
  { revalidate: false }
);

export function getPatches(pointer: SnapshotPointer | null = null): Promise<string[]> {
  return pointer ? fetchPatches(pointer) : getBundledPatches();
}

const CHARACTER_RELEASE_PATCHES: Partial<Record<number, string>> = {
  91: "12.5",
  92: "13.2",
};

/** New characters have no ranked history before their release patch. */
export function selectCharacterPatches(characterCode: number, patches: string[]): string[] {
  const releasePatch = CHARACTER_RELEASE_PATCHES[characterCode];
  if (!releasePatch) return patches;
  return [
    ...new Set([
      releasePatch,
      ...patches.filter((patch) => comparePatchVersionsDescending(patch, releasePatch) <= 0),
    ]),
  ].sort(comparePatchVersionsDescending);
}
