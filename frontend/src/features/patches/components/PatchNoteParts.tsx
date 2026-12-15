import type { ChangeType, PatchChange } from "@/data/patch-notes";
import styles from "./PatchNotes.module.css";

export const TONE_MARK: Record<ChangeType, string> = { buff: "▲", nerf: "▼", rework: "◆" };

/** 실험체 한 명의 변경을 하나의 성격으로 요약: 섞이면 조정. */
export function groupChangeType(changes: Pick<PatchChange, "changeType">[]): ChangeType {
  const types = new Set(changes.map((change) => change.changeType));
  if (types.has("rework") || (types.has("buff") && types.has("nerf"))) return "rework";
  return types.has("buff") ? "buff" : "nerf";
}

export function TonePill({
  type,
  label,
  count,
}: {
  type: ChangeType;
  label: string;
  count?: number;
}) {
  return (
    <span className={styles.pill} data-tone={type}>
      <span aria-hidden="true">{TONE_MARK[type]}</span>
      {label}
      {typeof count === "number" ? <span className={styles.num}>{count}</span> : null}
    </span>
  );
}

export function SplitBar({
  buffs,
  nerfs,
  reworks,
  thin = false,
}: {
  buffs: number;
  nerfs: number;
  reworks: number;
  thin?: boolean;
}) {
  return (
    <span className={styles.splitBar} data-thin={thin || undefined} aria-hidden="true">
      {buffs > 0 ? <span data-tone="buff" style={{ flexGrow: buffs }} /> : null}
      {nerfs > 0 ? <span data-tone="nerf" style={{ flexGrow: nerfs }} /> : null}
      {reworks > 0 ? <span data-tone="rework" style={{ flexGrow: reworks }} /> : null}
    </span>
  );
}

/** "늑대 맹습(R) · 추가 공격력 계수" → { key: "R", skill: "늑대 맹습", stat: "추가 공격력 계수" } */
export function splitPatchTarget(target: string): {
  key: string | null;
  skill: string | null;
  stat: string;
} {
  const skillMatch = target.match(/^(.+?)\(([^)]{1,12})\)\s*[·-]\s*(.+)$/);
  if (skillMatch) {
    return { key: skillMatch[2].trim(), skill: skillMatch[1].trim(), stat: skillMatch[3].trim() };
  }
  const dashKey = target.match(/^([A-Z]{1,2}\d?)\s*-\s*(.+)$/);
  if (dashKey) return { key: dashKey[1], skill: null, stat: dashKey[2].trim() };
  const dot = target.indexOf("·");
  if (dot > 0) {
    return { key: null, skill: target.slice(0, dot).trim(), stat: target.slice(dot + 1).trim() };
  }
  return { key: null, skill: null, stat: target };
}
