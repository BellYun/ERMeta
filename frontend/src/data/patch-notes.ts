import {
  FORECAST_PATCH_VERSION,
  comparePatchVersionsDescending,
  isPublicPatchVersion,
} from "@/features/patches/lib/publicPatchVersion";
import { PATCH_NOTES as PATCH_10_1 } from "./10.1";
import type { ChangeType, CharacterPatchNote } from "./10.1";
import { PATCH_NOTES as PATCH_10_2 } from "./10.2";
import { PATCH_NOTES as PATCH_10_3 } from "./10.3";
import { PATCH_NOTES as PATCH_10_4 } from "./10.4";
import { PATCH_NOTES as PATCH_10_5 } from "./10.5";
import { PATCH_NOTES as PATCH_10_6 } from "./10.6";
import { PATCH_NOTES as PATCH_10_7 } from "./10.7";
import { PATCH_NOTES as PATCH_11_0 } from "./11.0";
import { PATCH_NOTES as PATCH_11_1 } from "./11.1";
import { PATCH_NOTES as PATCH_11_2 } from "./11.2";
import { PATCH_NOTES as PATCH_11_3 } from "./11.3";
import { PATCH_NOTES as PATCH_11_4 } from "./11.4";
import { PATCH_NOTES as PATCH_11_5 } from "./11.5";
import { PATCH_NOTES as PATCH_11_6 } from "./11.6";
import { PATCH_NOTES as PATCH_11_7 } from "./11.7";
import { PATCH_NOTES as PATCH_12_0 } from "./12.0";
import { PATCH_NOTES as PATCH_12_1 } from "./12.1";
import { PATCH_NOTES as PATCH_12_2 } from "./12.2";
import { PATCH_NOTES as PATCH_12_3 } from "./12.3";
import { PATCH_NOTES as PATCH_12_4 } from "./12.4";
import { PATCH_NOTES as PATCH_12_5 } from "./12.5";
import { PATCH_NOTES as PATCH_12_6 } from "./12.6";
import { PATCH_NOTES as PATCH_12_7 } from "./12.7";
import { PATCH_NOTES as PATCH_13_0 } from "./13.0";
import { PATCH_NOTES as PATCH_13_1 } from "./13.1";
import { PATCH_NOTES as PATCH_13_2 } from "./13.2";
import { PATCH_NOTES as PATCH_13_3 } from "./13.3";

export type { ChangeType, PatchChange, CharacterPatchNote } from "./10.1";

export const PATCH_NOTES: CharacterPatchNote[] = [
  ...PATCH_10_1,
  ...PATCH_10_2,
  ...PATCH_10_3,
  ...PATCH_10_4,
  ...PATCH_10_5,
  ...PATCH_10_6,
  ...PATCH_10_7,
  ...PATCH_11_0,
  ...PATCH_11_1,
  ...PATCH_11_2,
  ...PATCH_11_3,
  ...PATCH_11_4,
  ...PATCH_11_5,
  ...PATCH_11_6,
  ...PATCH_11_7,
  ...PATCH_12_0,
  ...PATCH_12_1,
  ...PATCH_12_2,
  ...PATCH_12_3,
  ...PATCH_12_4,
  ...PATCH_12_5,
  ...PATCH_12_6,
  ...PATCH_12_7,
  ...PATCH_13_0,
  ...PATCH_13_1,
  ...PATCH_13_2,
  ...PATCH_13_3,
];

export function getCharacterPatchNote(
  characterCode: number,
  patch: string
): CharacterPatchNote | undefined {
  return PATCH_NOTES.find((note) => note.characterCode === characterCode && note.patch === patch);
}

export function getAllPatchVersions(): string[] {
  const set = new Set(PATCH_NOTES.map((n) => n.patch));
  return [...set].filter(isPublicPatchVersion).sort(comparePatchVersionsDescending);
}

/** 통계 수집 여부와 관계없이, 변경이 기록된 실험체 패치를 최신순으로 반환한다. */
export function getCharacterPatchHistory(characterCode: number): CharacterPatchNote[] {
  return PATCH_NOTES.filter(
    (note) =>
      note.characterCode === characterCode &&
      note.changes.length > 0 &&
      isPublicPatchVersion(note.patch)
  ).sort((a, b) => comparePatchVersionsDescending(a.patch, b.patch));
}

// 통계 계산에서 제외할 패치 (표본/메타가 왜곡된 프리시즌 등). 패치노트 이력에는 그대로 노출.
export const PRESEASON_PATCHES = new Set(["11.0", "12.0", "13.0"]);
export const STATS_EXCLUDED_PATCHES = new Set([...PRESEASON_PATCHES, FORECAST_PATCH_VERSION]);

export function isStatsExcludedPatch(patch: string): boolean {
  return STATS_EXCLUDED_PATCHES.has(patch);
}

// 통계용 패치 목록 (최신순). 제외 패치를 뺀다.
export function getStatsPatchVersions(): string[] {
  return getAllPatchVersions().filter((p) => !STATS_EXCLUDED_PATCHES.has(p));
}

export const MIN_VISIBLE_STATS_PATCH_VERSION = "11.1";

export function isVisibleStatsPatchVersion(patch: string): boolean {
  return (
    isPublicPatchVersion(patch) &&
    !STATS_EXCLUDED_PATCHES.has(patch) &&
    comparePatchVersionsDescending(patch, MIN_VISIBLE_STATS_PATCH_VERSION) <= 0
  );
}

// 메인 및 실험체 분석 선택 목록은 11.1부터 공개 상한까지 노출한다.
export function getVisibleStatsPatchVersions(): string[] {
  return getAllPatchVersions().filter(isVisibleStatsPatchVersion);
}

export interface PatchSummary {
  patch: string;
  totalChanges: number;
  buffs: number;
  nerfs: number;
  reworks: number;
  characterCount: number;
}

export function getPatchSummary(patch: string): PatchSummary {
  const notes = PATCH_NOTES.filter((n) => n.patch === patch);
  const tally: Record<ChangeType, number> = { buff: 0, nerf: 0, rework: 0 };
  let totalChanges = 0;
  for (const note of notes) {
    for (const change of note.changes) {
      tally[change.changeType] += 1;
      totalChanges += 1;
    }
  }
  return {
    patch,
    totalChanges,
    buffs: tally.buff,
    nerfs: tally.nerf,
    reworks: tally.rework,
    characterCount: notes.length,
  };
}

export function getNotesByPatch(patch: string): CharacterPatchNote[] {
  return PATCH_NOTES.filter((n) => n.patch === patch).sort(
    (a, b) => a.characterCode - b.characterCode
  );
}
