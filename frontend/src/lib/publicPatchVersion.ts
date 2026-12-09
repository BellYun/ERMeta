export const FORECAST_PATCH_VERSION = "13.3";
export const MAX_PUBLIC_PATCH_VERSION = FORECAST_PATCH_VERSION;

export function comparePatchVersionsDescending(left: string, right: string): number {
  const [leftMajor, leftMinor] = left.split(".").map(Number);
  const [rightMajor, rightMinor] = right.split(".").map(Number);
  return rightMajor - leftMajor || rightMinor - leftMinor;
}

/** The same patch number in the previous season (12.7 → 11.7). */
export function getPreviousSeasonPatchVersion(version: string): string {
  const [major, minor] = version.split(".").map(Number);
  return `${major - 1}.${minor}`;
}

export function isPublicPatchVersion(version: string): boolean {
  return (
    /^\d+\.\d+$/.test(version) &&
    comparePatchVersionsDescending(version, MAX_PUBLIC_PATCH_VERSION) >= 0
  );
}

export function isPublicStatsPatchVersion(version: string): boolean {
  return version !== FORECAST_PATCH_VERSION && isPublicPatchVersion(version);
}
