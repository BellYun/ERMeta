"use client";

import { ChevronDown, ChevronRight, GitBranch, Sparkles } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import * as React from "react";
import type { CharacterSkillBuildResult } from "@/app/api/builds/skills/route";
import type { TacticalSkillItem } from "@/features/character/lib/characterAnalysisData";
import {
  getSkillSlotLabel,
  getSkillMasteryOrder,
  getTacticalSkillLevel,
  mergeSkillOrderChoices,
  normalizeSkillGroupCode,
  resolveTacticalSkillGroupCode,
  selectTacticalSkillChoices,
  type SkillOrderChoice,
  type TacticalSkillChoice,
} from "@/features/character/lib/characterBuildChoices";
import { loadSnapshotSkills } from "@/features/character/lib/characterBuildSnapshot";
import { getCharacterSkillIconUrl } from "@/features/character/lib/characterSkillIcons";
import { cn } from "@/shared/lib/utils";
import { useL10nNamespace } from "@/shared/providers/L10nProvider";
import styles from "./CharacterBuildAnalyzer.module.css";

interface CharacterSkillBuildAnalyzerProps {
  characterCode: number;
  tier: string;
  patchVersion: string | null;
  bestWeapon: number | null;
  mainCore: number | null;
  coreTacticalSkills?: TacticalSkillItem[];
  weaponTacticalSkills?: TacticalSkillItem[];
}

const EMPTY_RESULT: CharacterSkillBuildResult = {
  skillOrders: [],
  tacticalSkills: [],
};

const SKILL_ORDER_LEVEL_LIMIT = 17;

function stripGameMarkup(value: string): string {
  return value.replace(/<[^>]+>/g, "").trim();
}

function resolveSkillName(skillNames: Map<string, string>, skillCode: number): string {
  const normalized = normalizeSkillGroupCode(skillCode);
  const value =
    skillNames.get(`Skill/Group/Name/${skillCode}`) ??
    skillNames.get(`Skill/Group/Name/${normalized}`) ??
    skillNames.get(`Skill/Code/Name/${skillCode}`);
  return value ? stripGameMarkup(value) : String(skillCode);
}

function formatSigned(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}`;
}

function SkillOrderPanel({
  characterCode,
  bestWeapon,
  orders,
  skillNames,
}: {
  characterCode: number;
  bestWeapon: number | null;
  orders: SkillOrderChoice[];
  skillNames: Map<string, string>;
}) {
  const t = useTranslations("characterDetailed");
  const synergyT = useTranslations("synergyResults");
  const tierRankingT = useTranslations("tierRanking");
  const [showAll, setShowAll] = React.useState(false);
  const visibleOrders = showAll ? orders : orders.slice(0, 2);

  return (
    <div className={cn(styles.card, "flex flex-col")}>
      <header className={cn(styles.heading, styles.cardHeading)}>
        <h4 className={styles.title}>
          <GitBranch size={16} aria-hidden="true" />
          {t("sections.skillMasterOrder")}
        </h4>
      </header>

      {orders.length === 0 ? (
        <div className="flex min-h-40 items-center justify-center px-4 py-8 text-center text-sm text-[var(--color-muted-foreground)]">
          {t("empty.skillBuilds")}
        </div>
      ) : (
        <div className="flex flex-1 flex-col">
          <div className="hidden grid-cols-[minmax(174px,0.6fr)_minmax(0,1.65fr)_minmax(118px,0.45fr)] gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-2)]/30 px-3 py-1.5 text-xs font-medium text-[var(--color-muted-foreground)] md:grid">
            <span>{t("labels.masterOrder")}</span>
            <span>{t("labels.levelOrder")}</span>
            <span>{t("labels.performance")}</span>
          </div>

          <div className="flex-1 divide-y divide-[var(--color-border)]">
            {visibleOrders.map((order, orderIndex) => {
              const visibleSkills = order.skills.slice(0, SKILL_ORDER_LEVEL_LIMIT);
              const masteryOrder = getSkillMasteryOrder(characterCode, visibleSkills);
              const masteredStepIndices = new Set(
                masteryOrder.filter((step) => step.isMastered).map((step) => step.stepIndex)
              );

              return (
                <article
                  key={`${order.skills.join("-")}-${orderIndex}`}
                  className="grid min-w-0 gap-3 px-3 py-3 md:min-h-24 md:grid-cols-[minmax(174px,0.6fr)_minmax(0,1.65fr)_minmax(118px,0.45fr)] md:items-center"
                >
                  <div className="min-w-0">
                    <span className="mb-2 block text-[10px] font-medium text-[var(--color-muted-foreground)] md:hidden">
                      {t("labels.buildNumber", { number: orderIndex + 1 })}
                      {" · "}
                      {t("labels.masterOrder")}
                    </span>
                    <div className="flex min-w-0 items-center gap-0.5">
                      {masteryOrder.map((step, index) => {
                        const name = resolveSkillName(skillNames, step.skillCode);
                        const iconUrl = getCharacterSkillIconUrl(
                          characterCode,
                          step.slot,
                          bestWeapon
                        );
                        return (
                          <React.Fragment key={step.slot}>
                            {index > 0 && (
                              <ChevronRight
                                aria-hidden="true"
                                className="h-2.5 w-2.5 shrink-0 text-[var(--color-muted-foreground)]"
                              />
                            )}
                            <span
                              title={name}
                              aria-label={`${step.slot}: ${name}`}
                              className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] text-[11px] font-bold text-[var(--color-accent-foreground)] shadow-sm"
                            >
                              {iconUrl ? (
                                <>
                                  <Image
                                    aria-hidden="true"
                                    src={iconUrl}
                                    alt=""
                                    width={32}
                                    height={32}
                                    unoptimized
                                    className="h-full w-full object-cover"
                                  />
                                  <span
                                    aria-hidden="true"
                                    className="absolute bottom-0 right-0 flex h-3.5 min-w-3.5 items-center justify-center rounded-tl bg-black/75 px-0.5 text-[8px] font-bold leading-none text-white"
                                  >
                                    {step.slot}
                                  </span>
                                </>
                              ) : (
                                step.slot
                              )}
                            </span>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <span className="mb-2 block text-[10px] font-medium text-[var(--color-muted-foreground)] md:hidden">
                      {t("labels.levelOrder")}
                    </span>
                    <ol className="flex min-w-0 flex-wrap gap-1">
                      {visibleSkills.map((skillCode, stepIndex) => {
                        const name = resolveSkillName(skillNames, skillCode);
                        const slot = getSkillSlotLabel(characterCode, skillCode);
                        const mastered = masteredStepIndices.has(stepIndex);
                        return (
                          <li
                            key={`${skillCode}-${stepIndex}`}
                            title={`${stepIndex + 1}. ${name}`}
                            className={cn(
                              "flex h-7 min-w-7 items-center justify-center rounded-md border px-1.5 text-[11px] font-semibold tabular-nums",
                              mastered
                                ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-surface)]"
                                : slot === "R"
                                  ? "border-[color-mix(in_srgb,var(--color-danger-readable)_24%,var(--color-border))] bg-[color-mix(in_srgb,var(--color-danger-readable)_10%,var(--color-surface))] text-[var(--color-danger-readable)]"
                                  : slot === "D"
                                    ? "border-[color-mix(in_srgb,var(--color-success)_24%,var(--color-border))] bg-[color-mix(in_srgb,var(--color-success)_10%,var(--color-surface))] text-[var(--color-success)]"
                                    : "border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-foreground)]"
                            )}
                          >
                            <span className="sr-only">{`${stepIndex + 1}. ${name}: `}</span>
                            <span aria-hidden="true">{slot}</span>
                          </li>
                        );
                      })}
                    </ol>
                  </div>

                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[var(--color-border)] pt-2 text-xs tabular-nums md:block md:border-l md:border-t-0 md:pl-3 md:pt-0">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted-foreground)]">
                        {t("stats.pickRate")}
                      </dt>
                      <dd className="font-medium text-[var(--color-accent-foreground)]">
                        {order.pickRate.toFixed(1)}%
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted-foreground)]">{t("stats.winRate")}</dt>
                      <dd
                        className={cn(
                          "font-medium",
                          order.winRate >= 12.5
                            ? "text-[var(--color-stat-up)]"
                            : "text-[var(--color-danger)]"
                        )}
                      >
                        {order.winRate.toFixed(1)}%
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted-foreground)]">
                        {t("stats.averageRp")}
                      </dt>
                      <dd className="font-medium text-[var(--color-foreground)]">
                        {formatSigned(order.averageRP)}
                      </dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>

          {orders.length > 2 && (
            <div className="mt-auto border-t border-[var(--color-border)] p-2">
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((current) => !current)}
                className="flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-2 text-[11px] font-semibold text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-surface-2)] hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              >
                {showAll
                  ? tierRankingT("collapse")
                  : synergyT("more", { visible: visibleOrders.length, total: orders.length })}
                <ChevronDown
                  aria-hidden="true"
                  className={cn("h-3.5 w-3.5 transition-transform", showAll && "rotate-180")}
                />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TacticalSkillIcon({ code }: { code: number }) {
  const [failed, setFailed] = React.useState(false);

  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-accent-foreground)]">
      {failed ? (
        <Sparkles size={16} aria-hidden="true" />
      ) : (
        <Image
          src={`/images/tactical-skills/${code}.webp`}
          alt=""
          width={32}
          height={32}
          className="game-icon-art"
          unoptimized
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}

export function TacticalSkillPanel({
  skills,
  skillNames,
  coreTacticalSkills,
  weaponTacticalSkills,
}: {
  skills: TacticalSkillChoice[];
  skillNames: Map<string, string>;
  coreTacticalSkills?: TacticalSkillItem[];
  weaponTacticalSkills?: TacticalSkillItem[];
}) {
  const t = useTranslations("characterDetailed");
  const cheatSheetT = useTranslations("characterRebuild.cheatSheet");
  const synergyT = useTranslations("synergyResults");
  const tierRankingT = useTranslations("tierRanking");
  const [showAll, setShowAll] = React.useState(false);
  const allSkills = selectTacticalSkillChoices(coreTacticalSkills, skills, weaponTacticalSkills);
  const visibleSkills = showAll ? allSkills : allSkills.slice(0, 2);

  return (
    <div className={cn(styles.card, "flex flex-col")}>
      <header className={cn(styles.heading, styles.cardHeading)}>
        <h4 className={styles.title}>
          <Sparkles size={16} aria-hidden="true" />
          {t("sections.tacticalSkills")}
        </h4>
      </header>

      {allSkills.length === 0 ? (
        <div className="flex min-h-40 items-center justify-center px-4 py-8 text-center text-sm text-[var(--color-muted-foreground)]">
          {t("empty.tacticalSkills")}
        </div>
      ) : (
        <div className="flex flex-1 flex-col">
          <ul className="m-0 grid flex-1 auto-rows-fr list-none divide-y divide-[var(--color-border)] p-0">
            {visibleSkills.map((skill) => {
              const groupCode = resolveTacticalSkillGroupCode(skill.code);
              const name = stripGameMarkup(
                skillNames.get(`Skill/Group/Name/${groupCode}`) ??
                  skillNames.get(`Skill/Group/Name/${skill.code}`) ??
                  skillNames.get(`Skill/Code/Name/${skill.code}`) ??
                  skillNames.get(`TacticalSkillSet/Code/Name/${skill.code}`) ??
                  String(skill.code)
              );
              const averageRP = "averageRP" in skill ? skill.averageRP : skill.avgRp;
              const level = getTacticalSkillLevel(skill, weaponTacticalSkills);

              return (
                <li
                  key={skill.code}
                  className="flex min-w-0 flex-col justify-center gap-2 px-3 py-3 md:min-h-24"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <TacticalSkillIcon code={groupCode} />
                    <div className="min-w-0">
                      <h5 className="text-xs font-semibold break-words text-[var(--color-foreground)]">
                        {name}
                      </h5>
                      {level != null && (
                        <span className="block text-[10px] leading-4 text-[var(--color-muted-foreground)]">
                          {cheatSheetT("tacticalLevel", { level })}
                        </span>
                      )}
                    </div>
                  </div>
                  <dl className="grid min-w-0 grid-cols-3 gap-2 text-xs leading-tight tabular-nums">
                    <div>
                      <dt className="text-[var(--color-muted-foreground)]">
                        {t("stats.pickRate")}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--color-accent)]">
                        {skill.pickRate.toFixed(1)}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--color-muted-foreground)]">{t("stats.winRate")}</dt>
                      <dd
                        className={cn(
                          "mt-0.5 font-semibold",
                          skill.winRate >= 12.5
                            ? "text-[var(--color-stat-up)]"
                            : "text-[var(--color-foreground)]"
                        )}
                      >
                        {skill.winRate.toFixed(1)}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--color-muted-foreground)]">
                        {t("stats.averageRp")}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--color-foreground)]">
                        {averageRP != null ? formatSigned(averageRP) : "—"}
                      </dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>

          {!coreTacticalSkills?.length && (
            <p className="px-3 py-2 text-xs text-[var(--color-muted-foreground)]">
              {cheatSheetT("tacticalScope")}
            </p>
          )}
          {allSkills.length > 2 && (
            <div className="mt-auto border-t border-[var(--color-border)] p-2">
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((current) => !current)}
                className="flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-2 text-[11px] font-semibold text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-surface-2)] hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              >
                {showAll
                  ? tierRankingT("collapse")
                  : synergyT("more", { visible: visibleSkills.length, total: allSkills.length })}
                <ChevronDown
                  aria-hidden="true"
                  className={cn("h-3.5 w-3.5 transition-transform", showAll && "rotate-180")}
                />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function CharacterSkillBuildAnalyzer({
  characterCode,
  tier,
  patchVersion,
  bestWeapon,
  mainCore,
  coreTacticalSkills,
  weaponTacticalSkills,
}: CharacterSkillBuildAnalyzerProps) {
  const t = useTranslations("characterDetailed");
  const { l10n: skillNames } = useL10nNamespace("skill-names");
  const [data, setData] = React.useState<CharacterSkillBuildResult>(EMPTY_RESULT);
  const [loading, setLoading] = React.useState(true);
  const mergedSkillOrders = React.useMemo(
    () => mergeSkillOrderChoices(data.skillOrders, characterCode),
    [data.skillOrders, characterCode]
  );

  React.useEffect(() => {
    if (!patchVersion) {
      setData(EMPTY_RESULT);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setData(EMPTY_RESULT);

    loadSnapshotSkills(
      { characterCode, tier, patchVersion, bestWeapon, mainCore },
      controller.signal
    )
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setData(EMPTY_RESULT);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [characterCode, tier, patchVersion, bestWeapon, mainCore]);

  return (
    <div className="space-y-3">
      <header className={styles.heading}>
        <h3 className={styles.title}>
          <GitBranch size={16} aria-hidden="true" />
          {t("sections.skillChoices")}
        </h3>
      </header>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,2.1fr)_minmax(220px,0.55fr)]">
        {loading ? (
          <div className="h-64 rounded-md bg-[var(--color-surface)]" />
        ) : (
          <SkillOrderPanel
            key={`${characterCode}-${tier}-${patchVersion}-${bestWeapon}-${mainCore}`}
            characterCode={characterCode}
            bestWeapon={bestWeapon}
            orders={mergedSkillOrders}
            skillNames={skillNames}
          />
        )}
        {loading && !coreTacticalSkills?.length && !weaponTacticalSkills?.length ? (
          <div className="h-64 rounded-md bg-[var(--color-surface)]" />
        ) : (
          <TacticalSkillPanel
            skills={data.tacticalSkills}
            skillNames={skillNames}
            coreTacticalSkills={coreTacticalSkills}
            weaponTacticalSkills={weaponTacticalSkills}
          />
        )}
      </div>
    </div>
  );
}
