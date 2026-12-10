"use client";

import { Zap } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { CharacterSkillBuildResult } from "@/app/api/builds/skills/route";
import type { TacticalSkillItem } from "@/features/character/lib/characterAnalysisData";
import {
  getSkillMasteryOrder,
  getSkillSlotLabel,
  getTacticalSkillLevel,
  resolveTacticalSkillGroupCode,
  selectTacticalSkillChoices,
} from "@/features/character/lib/characterBuildChoices";
import { getCharacterSkillIconUrl } from "@/features/character/lib/characterSkillIcons";
import { useL10nNamespace } from "@/shared/providers/L10nProvider";
import styles from "./CharacterAnalysis.module.css";

export type RecommendationStatus = "loading" | "ready" | "error";
const SLOTS = ["Q", "W", "E", "R", "T"] as const;
const LEVELS = Array.from({ length: 15 }, (_, index) => index + 1);

export function winRateTone(value: number | null | undefined) {
  return value == null ? undefined : value < 49 ? "negative" : value > 52 ? "positive" : "neutral";
}

export function PreGameSkillMatrix({
  characterCode,
  bestWeapon,
  data,
  status,
}: {
  characterCode: number;
  bestWeapon: number | null;
  data: CharacterSkillBuildResult | null;
  status: RecommendationStatus;
}) {
  const t = useTranslations("characterRebuild.cheatSheet");
  const order = data?.skillOrders[0];
  // Weapon mastery (D) does not spend a character level-up point.
  // Preserve unknown character entries rather than shifting later investments.
  const recordedSlots = order?.skills.map((code) => getSkillSlotLabel(characterCode, code)) ?? [];
  const slots = recordedSlots.filter((slot) => slot !== "D").slice(0, 15);
  const mastery = order
    ? getSkillMasteryOrder(characterCode, order.skills).filter((step) => step.slot !== "T")
    : [];
  const otherLevels = slots.flatMap((slot, index) =>
    slot === "S" ? [`${index + 1}: ${slot}`] : []
  );

  return (
    <section className={styles.skillMatrixSection} aria-busy={status === "loading"}>
      <div className={styles.cheatSectionHeading}>
        <h3>{t("skillsTitle")}</h3>
        {mastery.length > 0 && (
          <span className={styles.goldBadge} aria-label={t("masteryOrder")}>
            {mastery.map((step) => step.slot).join(" → ")}
          </span>
        )}
      </div>
      <table className={styles.skillMatrix}>
        <caption className="sr-only">{t("matrixCaption")}</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">{t("skill")}</span>
            </th>
            {LEVELS.map((level) => (
              <th scope="col" key={level}>
                {level}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SLOTS.map((slot) => {
            const icon = getCharacterSkillIconUrl(characterCode, slot, bestWeapon);
            return (
              <tr key={slot}>
                <th scope="row">
                  <span className={styles.matrixSkillLabel}>
                    {icon && <Image src={icon} width={20} height={20} alt="" unoptimized />}
                    {slot}
                  </span>
                </th>
                {LEVELS.map((level) => (
                  <td
                    key={level}
                    data-level={level}
                    data-learned={slots[level - 1] === slot || undefined}
                  >
                    {slots[level - 1] === slot ? level : <span aria-hidden="true">·</span>}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={styles.cheatFootnote} role={status !== "ready" ? "status" : undefined}>
        {status !== "ready"
          ? t(status === "loading" ? "skillsLoading" : "skillsError")
          : order
            ? t("skillSamples", {
                count: order.totalGames.toLocaleString(),
                rate: order.pickRate.toFixed(1),
              })
            : t("skillsUnavailable")}
        {recordedSlots.includes("D") && ` · ${t("weaponSkillNote")}`}
        {otherLevels.length > 0 && ` · ${t("otherSkills", { levels: otherLevels.join(", ") })}`}
      </p>
    </section>
  );
}

function TacticalSkillIcon({ groupCode }: { groupCode: number | null }) {
  const [failed, setFailed] = useState(false);

  return groupCode == null || failed ? (
    <Zap size={22} aria-hidden="true" />
  ) : (
    <Image
      src={`/images/tactical-skills/${groupCode}.webp`}
      alt=""
      fill
      sizes="44px"
      className="game-icon-art object-cover"
      unoptimized
      onError={() => setFailed(true)}
    />
  );
}

export function TacticalSkillRecommendation({
  data,
  status,
  coreTacticalSkills,
  weaponTacticalSkills,
}: {
  data: CharacterSkillBuildResult | null;
  status: RecommendationStatus;
  coreTacticalSkills?: TacticalSkillItem[];
  weaponTacticalSkills?: TacticalSkillItem[];
}) {
  const t = useTranslations("characterRebuild.cheatSheet");
  const rebuildT = useTranslations("characterRebuild");
  const { l10n } = useL10nNamespace("skill-names");
  const [tactical] = selectTacticalSkillChoices(
    coreTacticalSkills,
    data?.tacticalSkills,
    weaponTacticalSkills
  );
  const groupCode = tactical ? resolveTacticalSkillGroupCode(tactical.code) : null;
  const name = tactical
    ? (
        l10n.get(`Skill/Group/Name/${groupCode}`) ??
        l10n.get(`Skill/Group/Name/${tactical.code}`) ??
        l10n.get(`Skill/Code/Name/${tactical.code}`) ??
        l10n.get(`TacticalSkillSet/Code/Name/${tactical.code}`) ??
        String(tactical.code)
      )
        .replace(/<[^>]+>/g, "")
        .trim()
    : "—";
  const level = tactical ? getTacticalSkillLevel(tactical, weaponTacticalSkills) : undefined;
  return (
    <section
      className={styles.tacticalSection}
      aria-label={t("tacticalTitle")}
      aria-busy={!tactical && status === "loading"}
    >
      <div className={styles.tacticalChoice}>
        <span className={styles.tacticalIcon}>
          <TacticalSkillIcon key={groupCode} groupCode={groupCode} />
        </span>
        <div>
          <h3>{t("tacticalTitle")}</h3>
          <strong>{name}</strong>
          <span
            className={styles.tacticalLevel}
            title={level == null ? t("tacticalLevelUnavailable") : undefined}
          >
            {t("tacticalLevel", { level: level ?? "—" })}
          </span>
        </div>
      </div>
      <p
        className={styles.cheatFootnote}
        role={status !== "ready" && !tactical ? "status" : undefined}
      >
        {tactical
          ? `${rebuildT("pickRate")} ${tactical.pickRate.toFixed(1)}% · ${rebuildT("winRate")} ${tactical.winRate.toFixed(1)}%`
          : status !== "ready"
            ? t(status === "loading" ? "skillsLoading" : "skillsError")
            : t("tacticalUnavailable")}
      </p>
      {tactical && !coreTacticalSkills?.length && (
        <p className={styles.cheatFootnote}>{t("tacticalScope")}</p>
      )}
    </section>
  );
}
