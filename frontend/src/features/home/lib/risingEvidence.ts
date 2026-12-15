import {
  INDIRECT_BUFF_CHANGES,
  INDIRECT_BUFF_PATCH,
  INDIRECT_BUFFS_BY_PICK,
} from "@/data/13.3-indirect-buffs";
import { getCharacterPatchNote } from "@/data/patch-notes";
import { resolveWeaponName } from "@/features/character/lib/weaponMap";

/** 떡상 근거: 직접 버프 > 간접 수혜(많이 쓰는 아이템·특성·무기 스킬 상향) > 패치 외 상승 */
export type RisingEvidence =
  | { kind: "direct"; target: string; value?: string; /** 같은 픽이 함께 받은 간접 수혜(전부) */ indirect: string[] }
  | { kind: "indirect"; names: string[] }
  | { kind: "none" };

type IndirectChange = (typeof INDIRECT_BUFF_CHANGES)[number];

const INDIRECT_PRIORITY: Record<IndirectChange["category"], number> = {
  weaponSkills: 0,
  equipment: 1,
  skills: 2,
  traits: 3,
};

function indirectLabel(change: IndirectChange, names: Map<string, string>): string {
  switch (change.category) {
    case "traits":
      return names.get(`Trait/Name/${change.code}`) ?? change.name;
    case "equipment":
      return names.get(`Item/Name/${change.code}`) ?? change.name;
    case "skills":
      return names.get("Skill/Group/Name/4115000") ?? change.name;
    case "weaponSkills": {
      const skill = names.get("Skill/Group/Name/3004000");
      return skill ? `${resolveWeaponName(change.code, names)} ${skill}(D)` : change.name;
    }
    default:
      return change.name;
  }
}

function indirectBuffNames(
  pick: { characterNum: number; bestWeapon: number },
  patch: string,
  names: Map<string, string>
): string[] {
  if (patch !== INDIRECT_BUFF_PATCH) return [];
  const ids = INDIRECT_BUFFS_BY_PICK[`${pick.characterNum}:${pick.bestWeapon}`] ?? [];
  return ids
    .map((id) => INDIRECT_BUFF_CHANGES[id])
    .filter((change): change is IndirectChange => !!change)
    .sort((a, b) => INDIRECT_PRIORITY[a.category] - INDIRECT_PRIORITY[b.category])
    .map((c) => indirectLabel(c, names));
}

export function findRisingEvidence(
  pick: { characterNum: number; bestWeapon: number },
  patch: string,
  names: Map<string, string>
): RisingEvidence {
  const note = getCharacterPatchNote(pick.characterNum, patch);
  const directBuff = note?.changes.find(
    (change) =>
      change.changeType === "buff" &&
      (change.weaponMasteryCode == null || change.weaponMasteryCode === pick.bestWeapon)
  );
  const indirect = indirectBuffNames(pick, patch, names);
  if (directBuff) {
    // 직접·간접을 둘 다 받으면 직접 버프가 대표, 간접은 개수·툴팁으로 붙인다
    return { kind: "direct", target: directBuff.target, value: directBuff.valueSummary, indirect };
  }

  if (indirect.length > 0) {
    return { kind: "indirect", names: indirect.slice(0, 2) };
  }

  return { kind: "none" };
}

/** 표처럼 좁은 자리용 짧은 근거 (수치 없이 대상만) */
export function shortEvidenceText(evidence: RisingEvidence): string {
  if (evidence.kind === "direct") return evidence.target.split(" · ")[0].trim();
  if (evidence.kind === "indirect") return evidence.names.join(", ");
  return "";
}
