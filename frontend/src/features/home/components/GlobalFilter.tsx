"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import {
  type CharacterAnalysisTier,
  TIER_FILTER_LABEL_KEY,
  VISIBLE_TIER_FILTER_OPTIONS,
} from "@/features/character/lib/characterTier";
import { TierFilterIcon } from "@/features/rankings/components/TierFilterIcon";
import { analytics } from "@/shared/lib/analytics";
import { recordFeedbackBreadcrumb, setFeedbackContextState } from "@/shared/lib/feedbackContext";
import { cn } from "@/shared/lib/utils";
import { useFilter } from "./FilterContext";

export function GlobalFilter() {
  const { patch, tier, patches, setPatch, setTier } = useFilter();
  const [selectedTier, setSelectedTier] = React.useOptimistic(tier);
  const tierRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const t = useTranslations("globalFilter");
  const tierOptions = VISIBLE_TIER_FILTER_OPTIONS;

  React.useEffect(() => setFeedbackContextState("global_filter", { patch, tier }), [patch, tier]);

  const selectTier = (value: CharacterAnalysisTier) => {
    React.startTransition(() => {
      setSelectedTier(value);
      setTier(value);
    });
    analytics.tierGroupSelected(value);
    recordFeedbackBreadcrumb({
      type: "state",
      name: "global_filter_changed",
      metadata: { filter: "tier", value },
    });
  };

  const focusTierAt = (index: number) => {
    const normalized = (index + tierOptions.length) % tierOptions.length;
    tierRefs.current[normalized]?.focus();
    selectTier(tierOptions[normalized]);
  };

  const handleTierKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        e.preventDefault();
        focusTierAt(index + 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        e.preventDefault();
        focusTierAt(index - 1);
        break;
      case "Home":
        e.preventDefault();
        focusTierAt(0);
        break;
      case "End":
        e.preventDefault();
        focusTierAt(tierOptions.length - 1);
        break;
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 sm:gap-3">
      <div className="relative">
        <select
          aria-label={t("patchAria")}
          value={patch || patches[0] || ""}
          data-voc-action="global_filter_patch"
          onChange={(e) => {
            setPatch(e.target.value);
            analytics.patchSelected(e.target.value);
            recordFeedbackBreadcrumb({
              type: "state",
              name: "global_filter_changed",
              metadata: { filter: "patch", value: e.target.value },
            });
          }}
          className={cn(
            "h-12 appearance-none rounded-[5px] border border-[var(--color-border)] bg-[var(--color-surface)] pl-2.5 pr-7 font-mono text-xs font-bold text-[var(--color-foreground)]",
            "hover:border-[var(--color-border-light)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-accent)]",
            "transition-colors cursor-pointer sm:h-auto sm:bg-[var(--color-surface-2)] sm:py-1.5 sm:pl-3 sm:pr-8 sm:text-sm"
          )}
        >
          {patches.map((p) => (
            <option key={p} value={p}>
              {t("patchOption", { patch: p })}
            </option>
          ))}
          {patches.length === 0 && (
            <option value="" disabled>
              {t("noPatch")}
            </option>
          )}
        </select>
        <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 sm:right-2.5">
          <svg
            className="size-3.5 text-[var(--color-muted-foreground)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
          </svg>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label={t("tierAria")}
        aria-orientation="horizontal"
        className="flex min-w-0 flex-auto flex-wrap gap-1.5 sm:flex-none sm:gap-0 sm:rounded-[5px] sm:border sm:border-[var(--color-border)] sm:bg-[var(--color-surface-2)] sm:p-0.5"
      >
        {tierOptions.map((option, index) => {
          const isSelected = selectedTier === option;
          return (
            <button
              key={option}
              ref={(el) => {
                tierRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              data-voc-action="global_filter_tier"
              aria-checked={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => selectTier(option)}
              onKeyDown={(e) => handleTierKeyDown(e, index)}
              className="dashboard-tab h-12 flex-1 gap-2 whitespace-nowrap px-2 text-xs leading-4 sm:h-auto sm:flex-none sm:px-3 sm:py-1.5 sm:text-[13px]"
              data-active={isSelected ? "true" : undefined}
            >
              <TierFilterIcon tier={option} />
              {`${t(TIER_FILTER_LABEL_KEY[option])}+`}
            </button>
          );
        })}
      </div>
    </div>
  );
}
