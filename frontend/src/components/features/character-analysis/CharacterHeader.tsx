"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import * as React from "react";
import type { CharacterStatsResponse } from "@/app/api/character/stats/[characterCode]/route";
import { useL10n } from "@/components/L10nProvider";
import { analytics } from "@/lib/analytics";
import { buildFallbackMap, getCharacterImageUrl, resolveCharacterName } from "@/lib/characterMap";
import { CHARACTER_ANALYSIS_TIERS } from "@/lib/characterTier";
import type { Tier } from "@/lib/design-tokens";
import { TierBadge } from "../TierBadge";
import styles from "./CharacterAnalysis.module.css";
import { winRateTone } from "./PreGameSkillMatrix";

const FALLBACK_MAP = buildFallbackMap();

interface CharacterHeaderProps {
  earlyDeathRate: number | null;
  loading: boolean;
  selectedCode: number;
  selectedTier: string;
  setSelectedTier: (tier: string) => void;
  patches: string[];
  selectedPatch: string | null;
  setSelectedPatch: (patch: string) => void;
  selectedWeapon: number | null;
  stats: CharacterStatsResponse | null;
  charTier: Tier | null;
  currentPatch: string | null;
}

/** WAI-ARIA Radio Group 키보드 네비게이션 — 화살표/Home/End */
function radioGroupKeyIndex(key: string, index: number, total: number): number | null {
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (index + 1) % total;
    case "ArrowLeft":
    case "ArrowUp":
      return (index - 1 + total) % total;
    case "Home":
      return 0;
    case "End":
      return total - 1;
    default:
      return null;
  }
}

export function CharacterHeader({
  earlyDeathRate,
  loading,
  selectedCode,
  selectedTier,
  setSelectedTier,
  patches,
  selectedPatch,
  setSelectedPatch,
  selectedWeapon,
  stats,
  charTier,
  currentPatch,
}: CharacterHeaderProps) {
  const { l10n } = useL10n();
  const t = useTranslations("characterHeader");
  const rebuildT = useTranslations("characterRebuild");
  const displayStat =
    selectedWeapon != null
      ? stats?.weapons.find((weapon) => weapon.bestWeapon === selectedWeapon)
      : stats;
  const characterName = resolveCharacterName(selectedCode, l10n, FALLBACK_MAP);
  const tierRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  // 누적(+) 티어 옵션 (다이아+ / 메테오+ / 미스릴+)
  const tierOptionsList = React.useMemo(
    () =>
      CHARACTER_ANALYSIS_TIERS.map((value) => {
        if (value === "DIAMOND_PLUS") {
          return { value, label: `${t("tiers.DIAMOND")}+` };
        }
        if (value === "METEORITE_PLUS") {
          return { value, label: `${t("tiers.METEORITE")}+` };
        }
        return { value, label: t("tiers.MITHRIL") };
      }),
    [t]
  );

  const handleTierKey = (e: React.KeyboardEvent, index: number) => {
    const next = radioGroupKeyIndex(e.key, index, tierOptionsList.length);
    if (next === null) return;
    e.preventDefault();
    const nextTier = tierOptionsList[next].value;
    setSelectedTier(nextTier);
    analytics.analysisTierChanged(nextTier);
    tierRefs.current[next]?.focus();
  };

  return (
    <div className={styles.characterHeader}>
      <div className={styles.heroTop}>
        <div className={styles.heroIdentity}>
          <div className={styles.heroPortrait}>
            <Image
              src={getCharacterImageUrl(selectedCode)}
              alt={characterName}
              fill
              className="object-cover"
              sizes="48px"
              priority
              unoptimized
            />
            {charTier && (
              <span className={styles.heroTier}>
                <TierBadge tier={charTier} />
              </span>
            )}
          </div>
          <div className="min-w-0">
            <h2>{characterName}</h2>
            <p className={styles.cheatFootnote}>
              {currentPatch && t("patch", { patch: currentPatch })}
              {displayStat &&
                !loading &&
                displayStat.totalGames > 0 &&
                ` · ${t("games", { count: displayStat.totalGames.toLocaleString() })}`}
            </p>
          </div>
        </div>
        <dl className={styles.kpiStrip} aria-busy={loading}>
          {[
            {
              label: rebuildT("winRate"),
              value: displayStat?.winRate == null ? "—" : `${displayStat.winRate.toFixed(1)}%`,
              tone: winRateTone(displayStat?.winRate),
            },
            {
              label: rebuildT("pickRate"),
              value: stats?.pickRate == null ? "—" : `${stats.pickRate.toFixed(1)}%`,
            },
            {
              label: t("averageRp"),
              value:
                displayStat?.averageRP == null
                  ? "—"
                  : `${displayStat.averageRP >= 0 ? "+" : ""}${displayStat.averageRP.toFixed(1)}`,
            },
            {
              label: rebuildT("earlyDeathRate"),
              value: earlyDeathRate == null ? "—" : `${earlyDeathRate.toFixed(1)}%`,
            },
          ].map((metric) => (
            <div key={metric.label}>
              <dt>{metric.label}</dt>
              <dd data-tone={!loading ? metric.tone : undefined}>{loading ? "—" : metric.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.headerControls}>
        <div
          role="radiogroup"
          aria-label={t("tierSelectorAria")}
          className={styles.headerRadioGroup}
        >
          {tierOptionsList.map((opt, index) => (
            <button
              key={opt.value}
              ref={(el) => {
                tierRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              data-voc-action="character_analysis_tier"
              aria-checked={selectedTier === opt.value}
              tabIndex={selectedTier === opt.value ? 0 : -1}
              onClick={() => {
                setSelectedTier(opt.value);
                analytics.analysisTierChanged(opt.value);
              }}
              onKeyDown={(event) => handleTierKey(event, index)}
              className={styles.headerOption}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {patches.length > 0 && (
          <label className={styles.patchSelect}>
            <span>{t("patchSelector")}</span>
            <select
              value={selectedPatch ?? patches[0]}
              data-voc-action="character_analysis_patch"
              onChange={(event) => setSelectedPatch(event.target.value)}
            >
              {patches.map((patch) => (
                <option key={patch} value={patch}>
                  {patch}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {earlyDeathRate != null && (
        <p className={styles.cheatFootnote}>{rebuildT("cheatSheet.labScope")}</p>
      )}
    </div>
  );
}
