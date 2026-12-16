import manifest from "@/data/season-stats-snapshot.json";
import { isSnapshotPointer } from "@/features/season-recap/lib/seasonSnapshotManifest.mjs";
import { fetchStaticJson } from "@/shared/lib/staticJson";

export interface SnapshotStatRow {
  characterNum: number;
  bestWeapon: number | null;
  totalGames: number;
  totalWins: number;
  totalRP: number;
  totalTop3: number;
  averageRank: number;
  tier: string;
  patchVersion: string;
}

export type SnapshotPointer = Pick<typeof manifest, "version" | "statsPatches">;
const bundledPointer = process.env.NEXT_PUBLIC_BUNDLED_SEASON_SNAPSHOT;
export const bundledSeasonSnapshot: SnapshotPointer = bundledPointer
  ? JSON.parse(bundledPointer)
  : manifest;

export function seasonSnapshotPath(file: string): string {
  return "/data/season-stats/" + bundledSeasonSnapshot.version + "/" + file;
}

function resolveSnapshotBase(): string | undefined {
  const explicit = process.env.NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL?.trim().replace(/\/+$/, "");
  if (explicit) {
    const normalized = explicit.toLowerCase();
    if (normalized === "off" || normalized === "false" || normalized === "local") return undefined;
    return explicit;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  if (!supabaseUrl) return undefined;

  const bucket =
    process.env.NEXT_PUBLIC_SUPABASE_SEASON_SNAPSHOT_BUCKET?.trim() ||
    process.env.SUPABASE_SEASON_SNAPSHOT_BUCKET?.trim() ||
    "season-stats";
  return `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}`;
}

const base = resolveSnapshotBase();
export const hasRemoteSeasonSnapshot = Boolean(base);
export const seasonSnapshot = hasRemoteSeasonSnapshot
  ? manifest
  : { ...manifest, ...bundledSeasonSnapshot };
const remoteBase = typeof window === "undefined" ? base : "/api/season-snapshot";
export const seasonSnapshotCacheTtlMs = hasRemoteSeasonSnapshot ? 60_000 : Infinity;

// Share pointer lookups between callers, but give each file request its own abortable deadline.
async function fetchRemoteJson<T>(file: string, signal?: AbortSignal): Promise<T | null> {
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  const timer = setTimeout(() => controller.abort(), 3000);
  signal?.addEventListener("abort", abort, { once: true });
  try {
    signal?.throwIfAborted();
    return await fetchStaticJson<T>(remoteBase + "/" + file, controller.signal);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

let pointerCache: { expires: number; request: Promise<SnapshotPointer | null> } | undefined;

export function seedRemoteSnapshotPointer(pointer: SnapshotPointer): void {
  // An ISR page can be older than a pointer the browser has already looked up.
  if (!hasRemoteSeasonSnapshot || pointerCache || !isSnapshotPointer(pointer)) return;
  pointerCache = {
    request: Promise.resolve(pointer),
    expires: Date.now() + seasonSnapshotCacheTtlMs,
  };
}

export function fetchRemoteSnapshotPointer(): Promise<SnapshotPointer | null> {
  if (!hasRemoteSeasonSnapshot) return Promise.resolve(null);
  if (!pointerCache || Date.now() >= pointerCache.expires) {
    const request = fetchRemoteJson<SnapshotPointer>("manifest.json")
      .then((value) =>
        value && isSnapshotPointer(value)
          ? { version: value.version, statsPatches: value.statsPatches }
          : null
      )
      .catch(() => null);
    pointerCache = { request, expires: Date.now() + seasonSnapshotCacheTtlMs };
  }
  return pointerCache.request;
}

const staleRemoteVersions = new Set<string>();
const remoteFreshnessChecks = new Map<string, Promise<boolean>>();

export function isRemoteSnapshotStale(version: string): boolean {
  return staleRemoteVersions.has(version);
}

export function markRemoteSnapshotStale(version: string): void {
  staleRemoteVersions.add(version);
}

function extractBuildPatch(file: string): string | null {
  const match = /^builds\/[^/]+\/(\d+\.\d+)-\d+\.json\.gz$/.exec(file);
  return match ? match[1] : null;
}

function getRemotePatchRows(version: string, patch: string): Promise<SnapshotStatRow[]> {
  if (remoteRows?.version !== version) {
    remoteRows = { version, requests: new Map() };
  }
  return cachedRows(remoteRows.requests, patch, () =>
    fetchRemoteJson(version + "/stats/" + patch + ".json")
  );
}

async function isRemoteBuildStale(pointer: SnapshotPointer, patch: string): Promise<boolean> {
  if (pointer.version === bundledSeasonSnapshot.version) return false;
  if (!bundledSeasonSnapshot.statsPatches.includes(patch)) return false;
  if (isRemoteSnapshotStale(pointer.version)) return true;
  if (patch !== bundledSeasonSnapshot.statsPatches[0]) return false;
  if (!pointer.statsPatches.includes(patch)) {
    staleRemoteVersions.add(pointer.version);
    return true;
  }

  const key = pointer.version + ":" + patch;
  let check = remoteFreshnessChecks.get(key);
  if (!check) {
    check = Promise.all([
      getRemotePatchRows(pointer.version, patch).catch(() => null),
      cachedRows(localRows, patch, () =>
        fetchStaticJson(seasonSnapshotPath("stats/" + patch + ".json"))
      ).catch(() => null),
    ])
      .then(([remote, local]) => {
        const stale =
          Array.isArray(remote) &&
          Array.isArray(local) &&
          sumStatRowGames(local) > sumStatRowGames(remote);
        if (stale) staleRemoteVersions.add(pointer.version);
        return stale;
      })
      .catch(() => false);
    remoteFreshnessChecks.set(key, check);
  }
  return check;
}

export async function fetchSeasonSnapshot<T>(
  file: string,
  signal?: AbortSignal
): Promise<T | null> {
  if (hasRemoteSeasonSnapshot) {
    signal?.throwIfAborted();
    const pointer = await fetchRemoteSnapshotPointer();
    signal?.throwIfAborted();
    if (pointer) {
      const buildPatch = extractBuildPatch(file);
      const stale = buildPatch
        ? await isRemoteBuildStale(pointer, buildPatch)
        : isRemoteSnapshotStale(pointer.version);
      signal?.throwIfAborted();
      if (!stale) {
        const data = await fetchRemoteJson<T>(pointer.version + "/" + file, signal).catch(
          () => null
        );
        signal?.throwIfAborted();
        if (data !== null) return data;
      }
    }
  }
  return fetchStaticJson<T>(seasonSnapshotPath(file), signal);
}

type RowRequests = Map<string, Promise<SnapshotStatRow[]>>;
const localRows: RowRequests = new Map();
let remoteRows: { version: string; requests: RowRequests } | undefined;

function cachedRows(
  cache: RowRequests,
  patch: string,
  load: () => Promise<SnapshotStatRow[] | null>
) {
  const cached = cache.get(patch);
  if (cached) return cached;
  const request = load()
    .then((rows) => {
      if (!Array.isArray(rows)) throw new Error("statistics_snapshot_missing_patch");
      return rows;
    })
    .catch((error) => {
      cache.delete(patch);
      throw error;
    });
  cache.set(patch, request);
  return request;
}

function sumStatRowGames(rows: SnapshotStatRow[]): number {
  let total = 0;
  for (const row of rows) {
    if (typeof row?.totalGames === "number" && Number.isFinite(row.totalGames)) {
      total += row.totalGames;
    }
  }
  return total;
}

export async function fetchSnapshotStatRows(
  patch: string,
  snapshot?: SnapshotPointer | null,
  readLocalRows?: (patch: string) => Promise<SnapshotStatRow[]>
): Promise<SnapshotStatRow[]> {
  const file = "stats/" + patch + ".json";
  const pointer = snapshot === undefined ? await fetchRemoteSnapshotPointer() : snapshot;
  const hasLocalPatch = bundledSeasonSnapshot.statsPatches.includes(patch);
  if (
    pointer?.statsPatches.includes(patch) &&
    (!hasLocalPatch || !isRemoteSnapshotStale(pointer.version))
  ) {
    try {
      const remote = await getRemotePatchRows(pointer.version, patch);
      if (
        hasLocalPatch &&
        (readLocalRows ||
          (patch === bundledSeasonSnapshot.statsPatches[0] && sumStatRowGames(remote) > 0))
      ) {
        const local = readLocalRows
          ? await readLocalRows(patch)
          : await cachedRows(localRows, patch, () => fetchStaticJson(seasonSnapshotPath(file)));
        if (sumStatRowGames(local) > sumStatRowGames(remote)) {
          staleRemoteVersions.add(pointer.version);
          return local;
        }
      }
      return remote;
    } catch {
      // Keep a transient failure out of the immutable remote version's row cache.
    }
  }
  if (!hasLocalPatch) return [];
  if (readLocalRows) return readLocalRows(patch);
  return cachedRows(localRows, patch, () => fetchStaticJson(seasonSnapshotPath(file)));
}
