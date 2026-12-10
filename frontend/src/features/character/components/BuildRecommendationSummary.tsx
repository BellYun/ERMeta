"use client";

import { Sparkles } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import * as React from "react";
import itemNameMap from "@/../const/itemNameMap.json";
import type { CharacterSkillBuildResult } from "@/app/api/builds/skills/route";
import { SLOTS } from "@/features/character/components/shared/item-utils";
import { ItemIcon } from "@/features/character/components/shared/ItemIcon";
import type { TacticalSkillItem } from "@/features/character/lib/characterAnalysisData";
import {
  loadSnapshotBuildRecommendation,
  loadSnapshotSkills,
  type BuildRecommendation,
} from "@/features/character/lib/characterBuildSnapshot";
import { hasTraitIcon } from "@/features/character/lib/traitCodes";
import { useL10n, useL10nNamespace } from "@/shared/providers/L10nProvider";
import styles from "./CharacterAnalysis.module.css";
import {
  PreGameSkillMatrix,
  TacticalSkillRecommendation,
  winRateTone,
  type RecommendationStatus,
} from "./PreGameSkillMatrix";

export function BuildRecommendationDetails({
  recommendation,
  status,
  section = "all",
  hideTitle = false,
  tacticalSkill,
}: {
  recommendation: BuildRecommendation | null;
  status: RecommendationStatus;
  section?: "all" | "traits" | "equipment";
  hideTitle?: boolean;
  tacticalSkill?: React.ReactNode;
}) {
  const t = useTranslations("characterRebuild");
  const detailedT = useTranslations("characterDetailed");
  const { l10n } = useL10n();
  const { l10n: itemL10n } = useL10nNamespace("item-names");
  const equipment = recommendation?.equipment;
  const traits = recommendation?.traits;
  const labels = [
    t("coreTrait"),
    t("summary.primarySubTrait", { slot: 1 }),
    t("summary.primarySubTrait", { slot: 2 }),
    t("summary.secondaryTrait", { slot: 1 }),
    t("summary.secondaryTrait", { slot: 2 }),
  ];
  const traitSlot = (index: number) => {
    const code = traits?.[index];
    const name = code == null ? "—" : (l10n.get(`Trait/Name/${code}`) ?? String(code));
    return (
      <li key={index} data-core={index === 0 || undefined} data-secondary={index > 2 || undefined}>
        <span className={styles.traitRing} data-active={code != null || undefined}>
          {code != null && hasTraitIcon(code) ? (
            <Image
              className="game-icon-art"
              src={`/TraitSkill/TraitSkillIcon_${code}.png`}
              alt=""
              aria-hidden="true"
              width={index === 0 ? 48 : 28}
              height={index === 0 ? 48 : 28}
            />
          ) : (
            <span className={styles.summaryTraitPlaceholder} aria-hidden="true" />
          )}
        </span>
        <span className={styles.traitName}>{name}</span>
        <span className={styles.summarySlot}>{labels[index]}</span>
      </li>
    );
  };

  return (
    <div className={styles.buildDetails} aria-busy={status === "loading"}>
      {section !== "equipment" && (
        <section>
          {!hideTitle && <h3>{t("summary.traitsTitle")}</h3>}
          <div className={styles.traitAnchors}>
            <ul className={styles.traitCore} aria-label={t("coreTrait")}>
              {traitSlot(0)}
            </ul>
            {tacticalSkill}
          </div>
          <div className={styles.traitBranches}>
            {[
              { key: "primaryTraits", slots: [1, 2], secondary: false },
              { key: "secondaryTraits", slots: [3, 4], secondary: true },
            ].map((group) => (
              <section
                key={group.key}
                className={styles.traitGroup}
                data-branch={group.secondary ? "secondary" : "primary"}
              >
                <h4>{t(`summary.${group.key}`)}</h4>
                <ul className={styles.traitTree} aria-label={t(`summary.${group.key}`)}>
                  {group.slots.map(traitSlot)}
                </ul>
              </section>
            ))}
          </div>
          {status === "ready" && !traits && (
            <p className={styles.hint}>{t("summary.traitsUnavailable")}</p>
          )}
          {recommendation?.traitStats && (
            <p className={styles.traitStats}>
              <span>
                {t("winRate")}{" "}
                <strong data-tone={winRateTone(recommendation.traitStats.winRate)}>
                  {recommendation.traitStats.winRate.toFixed(1)}%
                </strong>
              </span>
              <span>
                {t("samples", { count: recommendation.traitStats.totalGames.toLocaleString() })}
              </span>
            </p>
          )}
        </section>
      )}
      {section !== "traits" && (
        <section className={styles.equipmentSection}>
          {!hideTitle && (
            <h3>
              {t(
                recommendation?.equipmentFallback
                  ? "summary.equipmentFallbackTitle"
                  : "summary.equipmentTitle"
              )}
            </h3>
          )}
          {recommendation?.equipmentFallback && (
            <p className={styles.hint}>{t("summary.equipmentFallback")}</p>
          )}
          <ul className={styles.summaryEquipmentGrid}>
            {SLOTS.map((slot) => {
              const code = equipment?.[slot] ?? null;
              const name =
                code == null
                  ? "—"
                  : (itemL10n.get(`Item/Name/${code}`) ??
                    itemNameMap[String(code) as keyof typeof itemNameMap] ??
                    String(code));
              return (
                <li key={slot}>
                  <span className={styles.summarySlot}>{detailedT(`slots.${slot}`)}</span>
                  <span aria-hidden="true">
                    <ItemIcon code={code} name={name} size={44} />
                  </span>
                  <span className={styles.summaryItemName}>{name}</span>
                </li>
              );
            })}
          </ul>
          {equipment ? (
            <dl className={styles.summaryBuildMetrics}>
              {[
                [t("pickRate"), `${equipment.pickRate.toFixed(1)}%`],
                [t("winRate"), `${equipment.winRate.toFixed(1)}%`],
                [detailedT("stats.averageRank"), equipment.averageRank.toFixed(2)],
                [
                  detailedT("stats.averageRp"),
                  `${equipment.averageRP >= 0 ? "+" : ""}${equipment.averageRP.toFixed(1)}`,
                ],
              ].map(([label, value], index) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd data-tone={index === 1 ? winRateTone(equipment.winRate) : undefined}>
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            status === "ready" && <p className={styles.hint}>{t("summary.equipmentUnavailable")}</p>
          )}
        </section>
      )}
      {status !== "ready" && (
        <p className={styles.hint} role="status">
          {t(status === "loading" ? "summary.loading" : "summary.loadError")}
        </p>
      )}
    </div>
  );
}

/** The parent keys this component by selection so stale results never cross filters. */
export function BuildRecommendationSummary({
  characterCode,
  patchVersion,
  tier,
  bestWeapon,
  mainCore,
  traitPresetStatus = "ready",
  coreTacticalSkills,
  weaponTacticalSkills,
}: {
  characterCode: number;
  patchVersion: string | null;
  tier: string;
  bestWeapon: number | null;
  mainCore: number | null;
  traitPresetStatus?: RecommendationStatus;
  coreTacticalSkills?: TacticalSkillItem[];
  weaponTacticalSkills?: TacticalSkillItem[];
}) {
  const t = useTranslations("characterRebuild");
  const canLoad = patchVersion != null && bestWeapon != null && mainCore != null;
  const initialStatus = canLoad ? "loading" : traitPresetStatus;
  const [recommendation, setRecommendation] = React.useState<BuildRecommendation | null>(null);
  const [status, setStatus] = React.useState<RecommendationStatus>(initialStatus);
  const [skills, setSkills] = React.useState<{
    data: CharacterSkillBuildResult | null;
    status: RecommendationStatus;
  }>({ data: null, status: initialStatus });

  React.useEffect(() => {
    if (!patchVersion || bestWeapon == null || mainCore == null) return;
    const controller = new AbortController();
    const selection = { characterCode, patchVersion, tier, bestWeapon, mainCore };

    const recRequest = loadSnapshotBuildRecommendation(selection, controller.signal);
    void recRequest
      .then((rec) => {
        if (!controller.signal.aborted) {
          setRecommendation(rec);
          setStatus("ready");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRecommendation(null);
          setStatus("error");
        }
      });

    const skillRequest = loadSnapshotSkills(selection, controller.signal);

    void skillRequest
      .then((data) => {
        if (!controller.signal.aborted) setSkills({ data, status: "ready" });
      })
      .catch(() => {
        if (!controller.signal.aborted) setSkills({ data: null, status: "error" });
      });

    return () => controller.abort();
  }, [characterCode, patchVersion, tier, bestWeapon, mainCore]);

  const recommendationStatus = canLoad ? status : traitPresetStatus;
  const skillState = canLoad ? skills : { data: null, status: traitPresetStatus };

  return (
    <section
      className={styles.cheatSheet}
      aria-label={t("cheatSheet.title")}
      data-main-core={mainCore ?? undefined}
      aria-busy={recommendationStatus === "loading" || skillState.status === "loading"}
    >
      <header className={`${styles.studioHeading} ${styles.cheatSheetHeading}`}>
        <h2>
          <Sparkles size={16} aria-hidden="true" />
          {t("cheatSheet.title")}
        </h2>
        <p>{t("cheatSheet.beforeQueue")}</p>
      </header>
      <div className={styles.cheatGrid}>
        <div className={styles.cheatTraits}>
          <BuildRecommendationDetails
            recommendation={recommendation}
            status={recommendationStatus}
            section="traits"
            tacticalSkill={
              <TacticalSkillRecommendation
                {...skillState}
                coreTacticalSkills={coreTacticalSkills}
                weaponTacticalSkills={weaponTacticalSkills}
              />
            }
          />
        </div>
        <div className={styles.cheatPath}>
          <PreGameSkillMatrix
            characterCode={characterCode}
            bestWeapon={bestWeapon}
            data={skillState.data}
            status={skillState.status}
          />
          <BuildRecommendationDetails
            recommendation={recommendation}
            status={recommendationStatus}
            section="equipment"
          />
        </div>
      </div>
    </section>
  );
}
