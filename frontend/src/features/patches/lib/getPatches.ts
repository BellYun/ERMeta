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
import { seasonSnapshot } from "@/features/season-recap/lib/seasonSnapshot";
import { readSnapshotStatRows } from "@/features/season-recap/lib/server/seasonSnapshot";

async function fetchPatches(): Promise<string[]> {
  const patches = seasonSnapshot.patches
    .filter((patch) => patch.isActive)
    .map((patch) => patch.version)
    .filter(isVisibleStatsPatchVersion);
  const rows = await readSnapshotStatRows(HOME_META_TARGET_PATCH);
  const collectedGames = rows.reduce(
    (sum, row) => sum + ((HOME_BASE_TIERS as string[]).includes(row.tier) ? row.totalGames : 0),
    0
  );
  return filterReadyStatsPatchVersions(
    Array.from(new Set([...getVisibleStatsPatchVersions(), ...patches]))
      .filter((patch) => seasonSnapshot.statsPatches.includes(patch))
      .sort(comparePatchVersionsDescending),
    collectedGames
  );
}

export const getPatches = unstable_cache(
  fetchPatches,
  [
    "public-patches",
    process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
    MAX_PUBLIC_PATCH_VERSION,
    seasonSnapshot.version,
  ],
  { revalidate: false }
);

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
