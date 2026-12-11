import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

// This immutable archive ships in the repository even when newer shards live in Storage.
export const BASE_VERSION = "795a37f70283c759";

export function bundledSeasonSnapshot(directory, manifest, rebuildingPatch = null) {
  if (existsSync(join(directory, manifest.version))) return manifest;
  const baseStats = join(directory, BASE_VERSION, "stats");
  if (!existsSync(baseStats)) return manifest;
  const stats = new Set(readdirSync(baseStats));
  const statsPatches = manifest.statsPatches.filter((patch) => stats.has(patch + ".json"));
  if (
    rebuildingPatch &&
    manifest.statsPatches.some((p) => p !== rebuildingPatch && !statsPatches.includes(p))
  ) {
    throw new Error("Missing local stats for an earlier patch");
  }
  return {
    ...manifest,
    version: BASE_VERSION,
    statsPatches,
  };
}
