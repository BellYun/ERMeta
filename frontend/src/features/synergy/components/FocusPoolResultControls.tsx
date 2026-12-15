"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib/utils";

export interface FocusPoolResultFilter {
  focusOnly: boolean;
  setFocusOnly: (value: boolean) => void;
  openPool: () => void;
}

const buttonClass =
  "min-h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-xs font-semibold hover:bg-[var(--color-surface-2)]";
const activeClass =
  "border-[var(--color-accent)] bg-[var(--color-accent-muted)] text-[var(--color-accent-foreground)]";

export function FocusPoolResultControls({
  count,
  filter,
}: {
  count: number;
  filter: FocusPoolResultFilter;
}) {
  const t = useTranslations("focusWeaponPool");

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={filter.openPool}
        className={cn(buttonClass, count > 0 && activeClass)}
      >
        {count > 0 ? t("edit") : t("settings")}
      </button>
      {count > 0 && (
        <button
          type="button"
          aria-pressed={filter.focusOnly}
          onClick={() => filter.setFocusOnly(!filter.focusOnly)}
          className={cn(buttonClass, filter.focusOnly && activeClass)}
        >
          {t("only")}
        </button>
      )}
    </>
  );
}

/** 조합 추천(상세) 전용: [전체 | 내 풀 N] 범위 세그먼트. 풀 편집은 Step ① 카드에서. */
export function FocusPoolScopeToggle({
  count,
  filter,
}: {
  count: number;
  filter: FocusPoolResultFilter;
}) {
  const t = useTranslations("focusWeaponPool");
  if (count === 0) return null;

  return (
    <div className="synergy-scope" role="group" aria-label={t("scopeLabel")}>
      <button
        type="button"
        aria-pressed={!filter.focusOnly}
        onClick={() => filter.setFocusOnly(false)}
        className="synergy-scope__option"
      >
        {t("scopeAll")}
      </button>
      <button
        type="button"
        aria-pressed={filter.focusOnly}
        onClick={() => filter.setFocusOnly(true)}
        className="synergy-scope__option"
      >
        {t("scopePool")}
        <span className="synergy-scope__count">{count}</span>
      </button>
    </div>
  );
}

export function FocusPoolEmptyResults({ filter }: { filter: FocusPoolResultFilter }) {
  const t = useTranslations("focusWeaponPool");
  const resultsT = useTranslations("synergyResults");

  return (
    <div className="rounded-md border border-dashed border-[var(--color-border)] px-4 py-8 text-center">
      <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
        {resultsT("emptyFiltered")}
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => filter.setFocusOnly(false)} className={buttonClass}>
          {t("showAll")}
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={filter.openPool}
          className={buttonClass}
        >
          {t("edit")}
        </button>
      </div>
    </div>
  );
}
