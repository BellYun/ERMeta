/* Hallmark · Obsidian Workbench · five-axis combat cheat sheet */
import {
  AlertTriangle,
  Crosshair,
  Flame,
  HeartPulse,
  MapPin,
  Shield,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { RouteLocale } from "@/i18n/routing";
import styles from "./LabWorkbench.module.css";

export interface GroupEnrichmentData {
  total12Games: number;
  radar: {
    firepower: number;
    killDecisiveness: number;
    ccContribution: number;
    survivability: number;
    lateGamePower: number;
  };
  clutchStyle: "CLUTCH_CARRY" | "SURVIVAL_RUNNER" | "TACTICAL_BALANCED" | "VULNERABLE";
  rangeProfile: "long" | "mid" | "melee";
  combatPlan: "frontToBack" | "dive" | "peel" | "zoneControl";
}

export async function GroupCombatVisualCard({
  enrichment,
  locale,
}: {
  enrichment: GroupEnrichmentData;
  locale: RouteLocale;
}) {
  const t = await getTranslations({ locale, namespace: "CharacterLab" });
  const { radar, clutchStyle, rangeProfile, combatPlan, total12Games } = enrichment;
  const ClutchIcon =
    clutchStyle === "CLUTCH_CARRY" ? Trophy : clutchStyle === "VULNERABLE" ? AlertTriangle : Shield;
  const clutchColor =
    clutchStyle === "VULNERABLE"
      ? styles.danger
      : clutchStyle === "CLUTCH_CARRY"
        ? styles.gold
        : styles.cobalt;
  const metrics = [
    { key: "firepower", value: radar.firepower, icon: Flame },
    { key: "killDecisiveness", value: radar.killDecisiveness, icon: Crosshair },
    { key: "ccContribution", value: radar.ccContribution, icon: Shield },
    { key: "survivability", value: radar.survivability, icon: HeartPulse },
    { key: "lateGamePower", value: radar.lateGamePower, icon: Zap },
  ];
  const strongest = Math.max(...metrics.map((metric) => metric.value));

  return (
    <section className={styles.combatCard}>
      <header className={styles.cardHeader}>
        <h4>
          <Swords aria-hidden="true" />
          {t("combatTitle")}
        </h4>
        <span className={styles.period}>{t("combatPeriod")}</span>
      </header>
      <p className={styles.sample}>
        {total12Games > 0 ? t("combatSample", { count: total12Games }) : t("insufficient")}
      </p>

      <dl className={styles.combatMetrics}>
        {metrics.map((metric) => {
          const Icon = metric.icon;
          const highlighted = metric.value === strongest;
          return (
            <div
              key={metric.key}
              data-highlighted={highlighted || undefined}
              className={styles.metricRow}
            >
              <dt>
                <Icon aria-hidden="true" />
                <span>{t(`axes.${metric.key}`)}</span>
              </dt>
              <dd>
                <span aria-hidden="true" className={styles.track}>
                  <span style={{ width: `${Math.min(100, Math.max(0, metric.value))}%` }} />
                </span>
                <span className={styles.metricValue}>
                  {metric.value}
                  <span className="sr-only">{t("outOf100")}</span>
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      <p className={styles.scale}>{t("scale")}</p>

      <ul className={styles.combatTraits}>
        <li>
          <MapPin aria-hidden="true" />
          {t(`ranges.${rangeProfile}`)}
        </li>
        <li>
          <Swords aria-hidden="true" />
          {t(`plans.${combatPlan}`)}
        </li>
        <li className={clutchColor}>
          <ClutchIcon aria-hidden="true" />
          {t(`clutch.${clutchStyle}`)}
        </li>
      </ul>
    </section>
  );
}
