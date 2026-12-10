import characterBestWeapons from "@/../const/characterBestWeapons.json";
import trioSnapshot from "@/data/trio-builder-snapshot.json";
import { fetchWithRetry } from "@/shared/lib/fetchWithRetry";
import { parseTrioWeaponTupleBucket, type CachedTrioWeaponTuple } from "./trioWeaponTuple";

export const TRIO_BUCKET_PATCH = "12.1–12.7";
const MAX_CACHED_BUCKETS = 8;
const weaponsByCharacter: Record<string, { weaponCode: number }[]> = characterBestWeapons;
const cache = new Map<string, CachedTrioWeaponTuple[]>();
const inFlight = new Map<string, Promise<CachedTrioWeaponTuple[]>>();

export function getTrioWeaponBucketUrl(character: number, weapon: number): string {
  return `/data/trio-builder/${trioSnapshot.version}/${character}-${weapon}.json`;
}

export function getTrioWeaponAnchors(character: number, weapon: number | null): number[] {
  return (weaponsByCharacter[character] ?? [])
    .map(({ weaponCode }) => weaponCode)
    .filter((weaponCode) => weapon === null || weaponCode === weapon);
}

export async function loadTrioWeaponBucket(
  character: number,
  weapon: number
): Promise<CachedTrioWeaponTuple[]> {
  const url = getTrioWeaponBucketUrl(character, weapon);
  const cached = cache.get(url);
  if (cached) {
    cache.delete(url);
    cache.set(url, cached);
    return cached;
  }

  const pending = inFlight.get(url);
  if (pending) return pending;

  // Reuse the same anchor when partner selections change before the request completes.
  const request = fetchWithRetry<unknown>(url)
    .then((payload) => {
      const { items } = parseTrioWeaponTupleBucket(payload);
      cache.set(url, items);
      const oldest = cache.keys().next().value;
      if (cache.size > MAX_CACHED_BUCKETS && oldest !== undefined) cache.delete(oldest);
      return items;
    })
    .finally(() => {
      inFlight.delete(url);
    });

  inFlight.set(url, request);
  return request;
}
