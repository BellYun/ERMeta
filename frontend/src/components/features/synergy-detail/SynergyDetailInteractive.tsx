"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { SectionErrorBoundary } from "@/components/features/SectionErrorBoundary";
import { FocusWeaponPool } from "./FocusWeaponPool";
import { SynergyDetailResults } from "./SynergyDetailResults";
import { SynergyDetailSelectionProvider } from "./SynergyDetailSelectionStore";
import { WeaponAllySelector } from "./WeaponAllySelector";

export function SynergyDetailInteractive() {
  const t = useTranslations("synergyInteractive");
  const searchParams = useSearchParams();
  const isShareLanding =
    searchParams.get("source") === "share" || searchParams.get("utm_source") === "ergg_share";

  React.useEffect(() => {
    if (searchParams.get("focusPool") !== "open") return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("focus-weapon-pool")?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [searchParams]);

  return (
    <SynergyDetailSelectionProvider>
      <div className="composition-studio__workspace flex flex-col gap-3">
        {isShareLanding && (
          <div
            role="status"
            className="dashboard-panel px-3 py-2.5 text-sm text-[var(--color-foreground)] sm:px-4 sm:py-3"
          >
            {t("shareLanding")}
          </div>
        )}

        <section id="focus-weapon-pool" className="scroll-mt-24">
          <SectionErrorBoundary sectionName={t("poolSection")}>
            <FocusWeaponPool />
          </SectionErrorBoundary>
        </section>

        <div className="grid items-start gap-3 xl:grid-cols-[300px_minmax(0,1fr)]">
          <section className="dashboard-panel composition-studio__panel min-w-0 p-3 sm:p-4">
            <div className="home-section-header composition-studio__panel-heading flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--color-accent)] bg-[var(--color-accent-muted)] font-mono text-xs font-bold text-[var(--color-accent-foreground)]">
                  2
                </span>
                <h2 className="text-[1.05rem] font-bold text-[var(--color-foreground)] sm:text-[1.18rem]">
                  {t("alliesTitle")}
                </h2>
              </div>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {t("alliesHint")}
              </span>
            </div>
            <SectionErrorBoundary sectionName={t("alliesSection")}>
              <WeaponAllySelector />
            </SectionErrorBoundary>
          </section>

          <section className="dashboard-panel composition-studio__panel min-w-0 p-3 sm:p-4">
            <div className="home-section-header composition-studio__panel-heading flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--color-accent)] bg-[var(--color-accent-muted)] font-mono text-xs font-bold text-[var(--color-accent-foreground)]">
                  3
                </span>
                <h2 className="text-[1.05rem] font-bold text-[var(--color-foreground)] sm:text-[1.18rem]">
                  {t("resultsTitle")}
                </h2>
              </div>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {t("resultsHint")}
              </span>
            </div>
            <SectionErrorBoundary sectionName={t("resultsSection")}>
              <SynergyDetailResults />
            </SectionErrorBoundary>
          </section>
        </div>
      </div>
    </SynergyDetailSelectionProvider>
  );
}
