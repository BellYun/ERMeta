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

type Pointer = Pick<typeof manifest, "version" | "statsPatches">;
const bundledPointer = process.env.NEXT_PUBLIC_BUNDLED_SEASON_SNAPSHOT;
export const bundledSeasonSnapshot: Pointer = bundledPointer ? JSON.parse(bundledPointer) : manifest;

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

let pointerCache: { expires: number; request: Promise<Pointer | null> } | undefined;

function remotePointer(): Promise<Pointer | null> {
  if (!pointerCache || Date.now() >= pointerCache.expires) {
    const request = fetchRemoteJson<Pointer>("manifest.json")
      .then((value) => (isSnapshotPointer(value) ? value : null))
      .catch(() => null);
    pointerCache = { request, expires: Date.now() + seasonSnapshotCacheTtlMs };
  }
  return pointerCache.request;
}

export async function fetchSeasonSnapshot<T>(
  file: string,
  signal?: AbortSignal
): Promise<T | null> {
  if (hasRemoteSeasonSnapshot) {
    signal?.throwIfAborted();
    const pointer = await remotePointer();
    signal?.throwIfAborted();
    if (pointer) {
      const data = await fetchRemoteJson<T>(pointer.version + "/" + file, signal).catch(() => null);
      signal?.throwIfAborted();
      if (data !== null) return data;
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

export async function fetchSnapshotStatRows(patch: string): Promise<SnapshotStatRow[]> {
  const file = "stats/" + patch + ".json";
  const pointer = hasRemoteSeasonSnapshot ? await remotePointer() : null;
  if (pointer?.statsPatches.includes(patch)) {
    if (remoteRows?.version !== pointer.version) {
      remoteRows = { version: pointer.version, requests: new Map() };
    }
    try {
      return await cachedRows(remoteRows.requests, patch, () =>
        fetchRemoteJson(pointer.version + "/" + file)
      );
    } catch {
      // Keep a transient failure out of the immutable remote version's row cache.
    }
  }
  if (!bundledSeasonSnapshot.statsPatches.includes(patch)) return [];
  return cachedRows(localRows, patch, () => fetchStaticJson(seasonSnapshotPath(file)));
}
