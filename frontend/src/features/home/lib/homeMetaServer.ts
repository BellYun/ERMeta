import { unstable_cache } from "next/cache";
import { loadHomeMetaSnapshot } from "@/features/home/lib/homeMetaSnapshot";
import { isPatchPageTestFixtureMode } from "@/features/patches/lib/patchPageCache";
import { seasonSnapshot } from "@/features/season-recap/lib/seasonSnapshot";
import { readSnapshotStatRows } from "@/features/season-recap/lib/server/seasonSnapshot";
import { createEmptyHomeMetaStats, type HomeMetaStats } from "./homeMetaShared";

export async function getCachedHomeMetaStats(patchVersion: string): Promise<HomeMetaStats> {
  return unstable_cache(
    () => loadHomeMetaSnapshot(patchVersion, readSnapshotStatRows),
    [
      "home-meta-snapshot",
      process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
      seasonSnapshot.version,
      patchVersion,
    ],
    { revalidate: false }
  )();
}

export async function getPatchPageMetaStats(patchVersion: string): Promise<HomeMetaStats> {
  if (isPatchPageTestFixtureMode()) return createEmptyHomeMetaStats(patchVersion);
  return getCachedHomeMetaStats(patchVersion);
}
