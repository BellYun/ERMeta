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
  const openFromUrl = searchParams.get("focusPool") === "open";
  const [poolOpen, setPoolOpen] = React.useState(openFromUrl);
  const [focusOnly, setFocusOnly] = React.useState(false);

  React.useEffect(() => {
    if (openFromUrl) setPoolOpen(true);
  }, [openFromUrl]);

  const openPool = React.useCallback(() => setPoolOpen(true), []);
  const closePool = React.useCallback(() => {
    setPoolOpen(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has("focusPool")) {
      url.searchParams.delete("focusPool");
      window.history.replaceState(null, "", url);
    }
  }, []);

  const focusPool = React.useMemo(
    () => ({ focusOnly, setFocusOnly, openPool }),
    [focusOnly, openPool]
  );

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

        <div className="grid items-start gap-3 lg:grid-cols-[264px_minmax(0,1fr)] lg:items-stretch xl:grid-cols-[272px_minmax(0,1fr)]">
          <section className="dashboard-panel composition-studio__panel flex min-w-0 flex-col p-3 sm:p-4">
            <div className="home-section-header composition-studio__panel-heading flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--color-accent)] bg-[var(--color-accent-muted)] font-mono text-xs font-bold text-[var(--color-accent-foreground)]">
                  1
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
              <WeaponAllySelector collapsibleOnMobile />
            </SectionErrorBoundary>
          </section>

          <section className="dashboard-panel composition-studio__panel min-w-0 p-3 sm:p-4">
            <div className="home-section-header composition-studio__panel-heading flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--color-accent)] bg-[var(--color-accent-muted)] font-mono text-xs font-bold text-[var(--color-accent-foreground)]">
                  2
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
              <SynergyDetailResults focusPool={focusPool} />
            </SectionErrorBoundary>
          </section>
        </div>

        {poolOpen && <FocusWeaponPool onClose={closePool} />}
      </div>
    </SynergyDetailSelectionProvider>
  );
}
