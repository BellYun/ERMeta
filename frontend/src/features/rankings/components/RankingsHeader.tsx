"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { CharacterSearchCombobox } from "@/features/character/components/CharacterSearchCombobox";
import {
  TIER_FILTER_LABEL_KEY,
  VISIBLE_TIER_FILTER_OPTIONS,
} from "@/features/character/lib/characterTier";
import { useFilter } from "@/features/home/components/FilterContext";
import { TierFilterIcon } from "@/features/rankings/components/TierFilterIcon";
import { analytics } from "@/shared/lib/analytics";
import { recordFeedbackBreadcrumb, setFeedbackContextState } from "@/shared/lib/feedbackContext";
import styles from "./RankingsHeader.module.css";

interface RankingsHeaderProps {
  sampleCount?: number;
  trackedMatches?: string;
  previousPatch?: string | null;
  isLoading?: boolean;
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

export function RankingsHeader({
  sampleCount,
  trackedMatches,
  previousPatch,
  isLoading = false,
}: RankingsHeaderProps) {
  const { patch, tier, patches, setPatch, setTier } = useFilter();
  const tNav = useTranslations("navigation");
  const tFilter = useTranslations("globalFilter");
  const tHome = useTranslations("home");

  const tierRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const selectedPatch = patch || patches[0] || "";

  React.useEffect(() => {
    setFeedbackContextState("global_filter", { patch: selectedPatch, tier });
  }, [selectedPatch, tier]);

  const selectTier = React.useCallback(
    (value: string) => {
      React.startTransition(() => setTier(value));
      analytics.tierGroupSelected(value);
      recordFeedbackBreadcrumb({
        type: "state",
        name: "rankings_header_tier_changed",
        metadata: { tier: value },
      });
    },
    [setTier]
  );

  const handleTierKey = (e: React.KeyboardEvent, index: number) => {
    const next = radioGroupKeyIndex(e.key, index, VISIBLE_TIER_FILTER_OPTIONS.length);
    if (next === null) return;
    e.preventDefault();
    const nextTier = VISIBLE_TIER_FILTER_OPTIONS[next];
    selectTier(nextTier);
    tierRefs.current[next]?.focus();
  };

  const handlePatchChange = (newPatch: string) => {
    setPatch(newPatch);
    analytics.patchSelected(newPatch);
    recordFeedbackBreadcrumb({
      type: "state",
      name: "rankings_header_patch_changed",
      metadata: { patch: newPatch },
    });
  };

  const matchSummaryText = React.useMemo(() => {
    const parts: string[] = [];
    if (selectedPatch) {
      parts.push(tHome("patch", { patch: selectedPatch }));
    }
    if (trackedMatches) {
      parts.push(`${trackedMatches} 경기 분석`);
    } else if (sampleCount && sampleCount > 0) {
      parts.push(`${sampleCount.toLocaleString()} 경기 분석`);
    }
    return parts.join(" · ");
  }, [selectedPatch, trackedMatches, sampleCount, tHome]);

  return (
    <header className={styles.rankingsHeader} aria-label={tNav("characterRankings")}>
      <div className={styles.heroTop}>
        <div className={styles.heroIdentity}>
          <h1>{tNav("characterRankings")}</h1>
          {selectedPatch && (
            <span className={styles.patchBadge}>{tHome("patch", { patch: selectedPatch })}</span>
          )}
          {matchSummaryText && <span className={styles.matchSummary}>{matchSummaryText}</span>}
        </div>
        <div className={styles.heroSearch}>
          <CharacterSearchCombobox
            scroll={false}
            className="w-full"
            inputClassName="!h-8 !py-1 !pl-8 !pr-3 !text-xs !bg-[var(--studio-canvas)] !border-[var(--studio-rule)] focus:!border-[var(--color-accent-foreground)] !rounded-[6px]"
          />
        </div>
      </div>

      <div className={styles.headerControls}>
        <div className={styles.controlGroup}>
          <div
            role="radiogroup"
            aria-label={tFilter("tierAria")}
            className={styles.headerRadioGroup}
          >
            {VISIBLE_TIER_FILTER_OPTIONS.map((option, index) => {
              const isSelected = tier === option;
              return (
                <button
                  key={option}
                  ref={(el) => {
                    tierRefs.current[index] = el;
                  }}
                  type="button"
                  role="radio"
                  data-voc-action="rankings_header_tier"
                  aria-checked={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => selectTier(option)}
                  onKeyDown={(e) => handleTierKey(e, index)}
                  className={styles.headerOption}
                >
                  <TierFilterIcon tier={option} />
                  {`${tFilter(TIER_FILTER_LABEL_KEY[option])}+`}
                </button>
              );
            })}
          </div>

          {patches.length > 0 && (
            <label className={styles.patchSelect}>
              <span>
                {tFilter("patchOption", { patch: "" })
                  .replace(/\s*\{patch\}\s*/, "")
                  .trim() || "패치"}
              </span>
              <select
                aria-label={tFilter("patchAria")}
                value={selectedPatch}
                data-voc-action="rankings_header_patch"
                onChange={(e) => handlePatchChange(e.target.value)}
              >
                {patches.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className={styles.metaSummary} aria-busy={isLoading}>
          {isLoading ? (
            <span>{tHome("analysis.loading")}</span>
          ) : (
            <span>
              {sampleCount != null && sampleCount > 0 ? (
                <>
                  {tHome("analysis.sample")}:{" "}
                  <strong className="text-[var(--studio-ink)] font-mono">
                    {sampleCount.toLocaleString()}
                  </strong>
                  {" 판"}
                </>
              ) : null}
              {previousPatch ? (
                <>
                  {" · "}
                  {tHome("analysis.comparison")}: {previousPatch}
                </>
              ) : null}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
