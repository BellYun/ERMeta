"use client";

import { Share2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { PartnerSort } from "@/features/synergy/lib/pickPartnerStats";
import { MINIMUM_GAMES_OPTIONS } from "@/features/synergy/lib/synergyUrlState";
import { cn } from "@/shared/lib/utils";
import { SORT_OPTIONS } from "./constants";
import {
  FocusPoolResultControls,
  FocusPoolScopeToggle,
  type FocusPoolResultFilter,
} from "./FocusPoolResultControls";

const sorts = ["tierScore", ...SORT_OPTIONS.map(({ value }) => value)] as const;

export function parseCompositionSort(value: string | null): PartnerSort {
  return sorts.find((sort) => sort === value) ?? "tierScore";
}

interface CompositionResultsControlsProps {
  title?: string;
  actions?: { onShare: () => void; onReset: () => void; copied: boolean };
  focusCount: number;
  focusPool?: FocusPoolResultFilter;
  minimumGames: number;
  onMinimumGamesChange: (value: number) => void;
  sort: PartnerSort;
  onSortChange: (value: PartnerSort) => void;
  isDetail?: boolean;
}

const actionClass =
  "inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 font-semibold hover:bg-[var(--color-surface-2)]";

export function CompositionResultsControls({
  title,
  actions,
  focusCount,
  focusPool,
  minimumGames,
  onMinimumGamesChange,
  sort,
  onSortChange,
  isDetail,
}: CompositionResultsControlsProps) {
  const t = useTranslations("synergyResults");
  const partnerT = useTranslations("singlePartnerResults");
  const stepT = useTranslations("synergyInteractive");

  return (
    <div className="composition-results-controls">
      <div className="composition-results-header">
        <div className="composition-results-heading">
          {isDetail && (
            <span className="composition-results-step" aria-hidden="true">
              3
            </span>
          )}
          {isDetail ? (
            <div className="composition-results-titles min-w-0">
              <h2 className="text-[1.05rem] font-bold text-[var(--color-foreground)] sm:text-[1.1rem]">
                {stepT("stepResultsTitle")}
              </h2>
              {title && (
                <p className="composition-results-context" title={title}>
                  {title}
                </p>
              )}
            </div>
          ) : (
            title && (
              <h2
                className="text-[1.05rem] font-bold text-[var(--color-foreground)] sm:text-[1.1rem]"
                title={title}
              >
                {title}
              </h2>
            )
          )}
          {!focusPool && focusCount > 0 && (
            <span className="composition-results-pool-status">
              {t("focusFilter", { count: focusCount })}
            </span>
          )}
        </div>
        {(focusPool || actions) && (
          <div className="composition-results-actions flex max-w-full flex-wrap items-center gap-2">
            {focusPool &&
              (isDetail ? (
                <FocusPoolScopeToggle count={focusCount} filter={focusPool} />
              ) : (
                <FocusPoolResultControls count={focusCount} filter={focusPool} />
              ))}
            {actions && (
              <>
                <button
                  type="button"
                  onClick={actions.onShare}
                  data-voc-action={isDetail ? "synergy_detail_share" : undefined}
                  className={cn(
                    actionClass,
                    "text-[var(--color-foreground)] hover:border-[var(--color-border-light)]"
                  )}
                >
                  <Share2 className="h-3 w-3" />
                  {t(actions.copied ? "copied" : "share")}
                </button>
                <button
                  type="button"
                  onClick={actions.onReset}
                  aria-label={t("clearAllies")}
                  data-voc-action={isDetail ? "synergy_detail_reset" : undefined}
                  className={cn(
                    actionClass,
                    "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                  )}
                >
                  <X className="h-3 w-3" />
                  {t("reset")}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="composition-results-filters flex w-full flex-col gap-2 sm:flex-row sm:items-center">
        <label className="flex shrink-0 items-center gap-2 text-xs font-semibold text-[var(--color-muted-foreground)]">
          <span>{t("minimumGames")}</span>
          <select
            aria-label={t("minimumGames")}
            value={minimumGames}
            onChange={(event) => onMinimumGamesChange(Number(event.target.value))}
            data-voc-action={isDetail ? "synergy_detail_minimum_games" : undefined}
            className="min-h-[34px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 text-xs font-semibold text-[var(--color-foreground)] outline-none focus:border-[var(--color-border-light)]"
          >
            {MINIMUM_GAMES_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value === 0 ? t("allSamples") : t("gamesAtLeast", { count: value })}
              </option>
            ))}
          </select>
        </label>
        <div
          role="group"
          aria-label={partnerT("sort")}
          className="composition-results-sort flex w-full items-center gap-1 overflow-x-auto rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] p-0.5 xl:w-auto"
        >
          {sorts.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onSortChange(value)}
              data-voc-action={isDetail ? "synergy_detail_sort" : undefined}
              aria-pressed={sort === value}
              data-active={sort === value ? "true" : undefined}
              className={cn(
                "dashboard-tab flex min-h-[34px] shrink-0 items-center px-3 py-1 text-xs font-semibold sm:min-h-[30px]",
                sort !== value &&
                  "text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
              )}
            >
              {t(`sort.${value}`)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
