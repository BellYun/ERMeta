import "server-only";

import { unstable_cache } from "next/cache";
import {
  buildCharacterStatsResponse,
  selectCharacterStatRows,
  type CharacterStatsResponse,
} from "@/features/character/lib/characterStatsShared";
import { seasonSnapshot, type SnapshotPointer } from "@/features/season-recap/lib/seasonSnapshot";
import { readSnapshotStatRows } from "@/features/season-recap/lib/server/seasonSnapshot";

export type {
  CharacterStatsResponse,
  WeaponStatItem,
} from "@/features/character/lib/characterStatsShared";

async function fetchCharacterStatRowsServer(
  patchVersion: string,
  tier: string,
  pointer?: SnapshotPointer | null
) {
  return selectCharacterStatRows(await readSnapshotStatRows(patchVersion, pointer), tier);
}

export async function fetchCharacterStatsServer(
  characterCode: number,
  patchVersion: string,
  tier: string
): Promise<CharacterStatsResponse> {
  const allRows = await fetchCharacterStatRowsServer(patchVersion, tier);
  return buildCharacterStatsResponse(allRows, characterCode, patchVersion, tier);
}

async function getCachedCharacterStatRows(patchVersion: string, tier: string) {
  return unstable_cache(
    async () => fetchCharacterStatRowsServer(patchVersion, tier),
    [
      "character-stats-snapshot-rows",
      process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
      seasonSnapshot.version,
      patchVersion,
      tier,
    ],
    { revalidate: false }
  )();
}

export async function getCachedCharacterStats(
  characterCode: number,
  patchVersion: string,
  tier: string,
  pointer?: SnapshotPointer | null
): Promise<CharacterStatsResponse | null> {
  try {
    const allRows = pointer
      ? await fetchCharacterStatRowsServer(patchVersion, tier, pointer)
      : await getCachedCharacterStatRows(patchVersion, tier);
    return buildCharacterStatsResponse(allRows, characterCode, patchVersion, tier);
  } catch {
    return null;
  }
}
