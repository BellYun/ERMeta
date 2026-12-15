"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { SectionErrorBoundary } from "@/shared/ui/SectionErrorBoundary";
import { FocusWeaponPool } from "./FocusWeaponPool";
import { SynergyDetailResults } from "./SynergyDetailResults";
import { SynergyDetailSelectionProvider } from "./SynergyDetailSelectionStore";
import { SynergyPoolStepCard } from "./SynergyPoolStepCard";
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

        <div className="synergy-flow">
          <div className="synergy-flow__inputs">
            <SectionErrorBoundary sectionName={t("poolSection")}>
              <SynergyPoolStepCard onEdit={openPool} />
            </SectionErrorBoundary>

            <section
              className="synergy-step synergy-step--allies"
              aria-labelledby="synergy-step-allies-title"
            >
              <header className="synergy-step__head">
                <span className="synergy-step__num" aria-hidden="true">
                  2
                </span>
                <h2 id="synergy-step-allies-title" className="synergy-step__title">
                  {t("stepAlliesTitle")}
                </h2>
                <span className="synergy-step__tag">{t("stepAlliesHint")}</span>
              </header>
              <SectionErrorBoundary sectionName={t("alliesSection")}>
                <WeaponAllySelector collapsibleOnMobile />
              </SectionErrorBoundary>
            </section>
          </div>

          <section className="synergy-step synergy-step--results composition-studio__results min-w-0">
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
