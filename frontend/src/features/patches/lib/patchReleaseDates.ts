/** 공식 패치 적용일 (KST). 데이터 파일 주석의 공식 공지 날짜 기준, 알려진 패치만. */
export const PATCH_RELEASE_DATES: Readonly<Record<string, string>> = {
  "12.4": "2026-09-17",
  "12.5": "2026-10-01",
  "12.6": "2026-10-15",
  "12.7": "2026-10-29",
  "13.0": "2026-11-12",
  "13.1": "2026-11-19",
  "13.2": "2026-11-26",
  "13.3": "2026-12-10",
};

export function getPatchReleaseDate(version: string): string | null {
  return PATCH_RELEASE_DATES[version]?.replaceAll("-", ".") ?? null;
}
