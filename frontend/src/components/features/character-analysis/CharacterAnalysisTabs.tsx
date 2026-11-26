"use client";

import { BarChart3, FileText, Shield, Zap } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import styles from "./CharacterAnalysis.module.css";

export const ANALYSIS_TABS = ["overview", "power", "builds", "patches"] as const;
export type AnalysisTab = (typeof ANALYSIS_TABS)[number];
const ICONS = [BarChart3, Zap, Shield, FileText];

export function CharacterAnalysisTabs({
  activeTab,
  onChange,
  id,
}: {
  activeTab: AnalysisTab;
  onChange: (tab: AnalysisTab) => void;
  id: string;
}) {
  const t = useTranslations("characterRebuild");
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const root = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState(64);
  useEffect(() => {
    const header = document.querySelector(".site-header");
    if (!header) return;
    const measure = () => setHeaderHeight(header.getBoundingClientRect().height);
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    measure();
    return () => observer.disconnect();
  }, []);
  const select = (tab: AnalysisTab) => {
    if (tab === activeTab) return;
    const top = root.current?.getBoundingClientRect().top;
    if (top != null && top < headerHeight)
      window.scrollBy({ top: top - headerHeight, behavior: "instant" });
    onChange(tab);
  };
  return (
    <div
      ref={root}
      role="tablist"
      aria-label={t("navigation")}
      className={styles.tabs}
      style={{ top: headerHeight }}
    >
      {ANALYSIS_TABS.map((tab, index) => {
        const Icon = ICONS[index];
        return (
          <button
            key={tab}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${tab}`}
            aria-controls={`${id}-panel-${tab}`}
            aria-selected={activeTab === tab}
            aria-label={t(`tabs.${tab}`)}
            tabIndex={activeTab === tab ? 0 : -1}
            className={styles.tab}
            onClick={() => select(tab)}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % ANALYSIS_TABS.length
                  : event.key === "ArrowLeft"
                    ? (index - 1 + ANALYSIS_TABS.length) % ANALYSIS_TABS.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? ANALYSIS_TABS.length - 1
                        : null;
              if (next == null) return;
              event.preventDefault();
              // Manual activation keeps keyboard focus quick while a heavy panel loads.
              refs.current[next]?.focus();
            }}
          >
            <Icon size={18} aria-hidden="true" />
            <span className={styles.fullTabLabel}>{t(`tabs.${tab}`)}</span>
            <span className={styles.shortTabLabel}>{t(`shortTabs.${tab}`)}</span>
          </button>
        );
      })}
    </div>
  );
}
