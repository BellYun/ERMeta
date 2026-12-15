import type { RisingEvidence } from "@/features/home/lib/risingEvidence";
import type { CharacterPatchNote } from "@/data/patch-notes";
import type { CharacterRole } from "@/features/character/lib/characterMap";
import type { Tier } from "@/shared/lib/design-tokens";

export interface PrevStats {
  pickRate: number;
  winRate: number;
  averageRP?: number;
}

export interface DisplayRow {
  rank: number;
  rankChange: number | "new" | null;
  code: number;
  roles: CharacterRole[];
  weaponCode: number;
  hasWeaponIcon: boolean;
  name: string;
  weaponName: string;
  imageUrl: string;
  tier: Tier;
  pickRate: number;
  winRate: number;
  averageRP: number;
  prev: PrevStats | null;
  patchNote: CharacterPatchNote | null;
  /** 떡상 실험체 기준 통과 (직전 패치 대비 승률 의미 있게 상승) */
  rising?: boolean;
  /** 떡상 근거 (rising일 때만) */
  risingEvidence?: RisingEvidence;
}
