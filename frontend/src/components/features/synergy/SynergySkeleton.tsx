"use client";

import { useTranslations } from "next-intl";

/** 시너지 페이지 섹션별 Suspense fallback 스켈레톤 */

export function AllySelectorSkeleton() {
  return (
    <>
      <div className="flex gap-3">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="h-16 w-28 rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-surface-2)]"
          />
        ))}
      </div>
      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2">
        <div className="h-4 w-28 rounded bg-[var(--color-surface-2)] mb-2 ml-1" />
        <div className="h-8 w-full rounded-md bg-[var(--color-surface-2)] mb-2" />
        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-1">
          {Array.from({ length: 20 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-1 py-2">
              <div className="h-10 w-10 rounded-md bg-[var(--color-surface-2)]" />
              <div className="h-3 w-8 rounded bg-[var(--color-surface-2)]" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function ResultSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="h-14 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]"
        />
      ))}
    </div>
  );
}

export function SynergyDetailInteractiveSkeleton() {
  const t = useTranslations("synergyInteractive");

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[264px_minmax(0,1fr)] xl:grid-cols-[272px_minmax(0,1fr)]">
      {(
        [
          ["alliesTitle", "alliesHint", AllySelectorSkeleton],
          ["resultsTitle", "resultsHint", ResultSkeleton],
        ] as const
      ).map(([title, hint, Skeleton], index) => (
        <section
          key={title}
          className="dashboard-panel composition-studio__panel min-w-0 p-3 sm:p-4"
        >
          <div className="home-section-header composition-studio__panel-heading flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex items-center gap-2.5">
              <span>{index + 1}</span>
              <h2 className="font-bold text-[var(--color-foreground)]">{t(title)}</h2>
            </div>
            <span className="text-xs text-[var(--color-muted-foreground)]">{t(hint)}</span>
          </div>
          <Skeleton />
        </section>
      ))}
    </div>
  );
}
