"use client";

import { Info } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import * as React from "react";
import type { CharacterStatsResponse } from "@/app/api/character/stats/[characterCode]/route";
import {
  buildFallbackMap,
  getCharacterMiniWebpUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import {
  type CharacterAnalysisTier,
  TIER_FILTER_LABEL_KEY,
  VISIBLE_TIER_FILTER_OPTIONS,
} from "@/features/character/lib/characterTier";
import { TierBadge } from "@/features/rankings/components/TierBadge";
import { TierFilterIcon } from "@/features/rankings/components/TierFilterIcon";
import { analytics } from "@/shared/lib/analytics";
import type { Tier } from "@/shared/lib/design-tokens";
import { useL10n } from "@/shared/providers/L10nProvider";
import styles from "./CharacterAnalysis.module.css";
import { winRateTone } from "./PreGameSkillMatrix";

const FALLBACK_MAP = buildFallbackMap();

type KpiTooltipKey = "averageRpTooltip" | "earlyDeathRateTooltip";

interface CharacterHeaderProps {
  earlyDeathRate: number | null;
  loading: boolean;
  selectedCode: number;
  selectedTier: string;
  setSelectedTier: (tier: CharacterAnalysisTier) => void;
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
  const filterT = useTranslations("globalFilter");
  const rebuildT = useTranslations("characterRebuild");
  const sampledStats = stats && stats.totalGames > 0 ? stats : null;
  const displayStat =
    selectedWeapon != null
      ? sampledStats?.weapons.find((weapon) => weapon.bestWeapon === selectedWeapon)
      : sampledStats;
  const characterName = resolveCharacterName(selectedCode, l10n, FALLBACK_MAP);
  const tierRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const tooltipId = React.useId();
  const [activeTooltip, setActiveTooltip] = React.useState<KpiTooltipKey | null>(null);
  const tapStartedOpen = React.useRef(false);

  const handleTierKey = (e: React.KeyboardEvent, index: number) => {
    const next = radioGroupKeyIndex(e.key, index, VISIBLE_TIER_FILTER_OPTIONS.length);
    if (next === null) return;
    e.preventDefault();
    const nextTier = VISIBLE_TIER_FILTER_OPTIONS[next];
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
              src={getCharacterMiniWebpUrl(selectedCode)}
              alt={characterName}
              fill
              className="object-cover"
              sizes="64px"
              priority
              unoptimized
            />
          </div>
          <div className="min-w-0">
            <div className={styles.heroNameRow}>
              <h2>{characterName}</h2>
              {charTier && <TierBadge tier={charTier} format="full" />}
            </div>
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
              value: sampledStats == null ? "—" : `${sampledStats.pickRate.toFixed(1)}%`,
            },
            {
              label: t("averageRp"),
              tooltip: "averageRpTooltip" as const,
              value:
                displayStat?.averageRP == null
                  ? "—"
                  : `${displayStat.averageRP >= 0 ? "+" : ""}${displayStat.averageRP.toFixed(1)}`,
            },
            {
              label: rebuildT("earlyDeathRate"),
              tooltip: "earlyDeathRateTooltip" as const,
              value: earlyDeathRate == null ? "—" : `${earlyDeathRate.toFixed(1)}%`,
            },
          ].map(({ label, tooltip, value, tone }) => {
            const descriptionId = `${tooltipId}-${tooltip}`;
            const isOpen = activeTooltip === tooltip;
            const closeTooltip = () =>
              setActiveTooltip((current) => (current === tooltip ? null : current));

            return (
              <div key={label}>
                <dt>
                  {tooltip ? (
                    <>
                      <button
                        type="button"
                        className={styles.kpiTooltipTrigger}
                        aria-describedby={descriptionId}
                        onMouseEnter={() => setActiveTooltip(tooltip)}
                        onMouseLeave={closeTooltip}
                        onFocus={() => setActiveTooltip(tooltip)}
                        onBlur={closeTooltip}
                        onPointerDown={(event) => {
                          // A tap can focus or hover the button before click.
                          tapStartedOpen.current = event.pointerType !== "mouse" && isOpen;
                        }}
                        onClick={(event) => {
                          const shouldClose = event.detail === 0 ? isOpen : tapStartedOpen.current;
                          setActiveTooltip(shouldClose ? null : tooltip);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Escape" && isOpen) {
                            event.stopPropagation();
                            closeTooltip();
                          }
                        }}
                      >
                        <span>{label}</span>
                        <Info size={12} aria-hidden="true" />
                      </button>
                      <span
                        id={descriptionId}
                        role={isOpen ? "tooltip" : undefined}
                        hidden={!isOpen}
                        className={styles.kpiTooltip}
                      >
                        {t(tooltip)}
                      </span>
                    </>
                  ) : (
                    label
                  )}
                </dt>
                <dd data-tone={!loading ? tone : undefined} className={styles.kpiValue}>
                  {loading ? "—" : value}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
      <div className={styles.headerControls}>
        <div
          role="radiogroup"
          aria-label={t("tierSelectorAria")}
          className={styles.headerRadioGroup}
        >
          {VISIBLE_TIER_FILTER_OPTIONS.map((tier, index) => (
            <button
              key={tier}
              ref={(el) => {
                tierRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              data-voc-action="character_analysis_tier"
              aria-checked={selectedTier === tier}
              tabIndex={selectedTier === tier ? 0 : -1}
              onClick={() => {
                setSelectedTier(tier);
                analytics.analysisTierChanged(tier);
              }}
              onKeyDown={(event) => handleTierKey(event, index)}
              className={styles.headerOption}
            >
              <TierFilterIcon tier={tier} />
              {`${filterT(TIER_FILTER_LABEL_KEY[tier])}+`}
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
