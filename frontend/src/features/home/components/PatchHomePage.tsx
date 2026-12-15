import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getPatchTierForecastVersions } from "@/data/patch-tier-forecasts";
import { ADSENSE_SLOTS, canRenderAdSlot } from "@/features/ads/components/adsenseConfig";
import { getPatchPageMetaStats } from "@/features/home/lib/homeMetaServer";
import {
  buildHomeMetaView,
  createEmptyHomeMetaStats,
  DEFAULT_HOME_TIER,
  type HomeMetaStats,
} from "@/features/home/lib/homeMetaShared";
import { getPatchAnalysisVersions } from "@/features/patches/lib/patchAnalysis";
import { FORECAST_PATCH_VERSION } from "@/features/patches/lib/publicPatchVersion";
import { TierRankingTable } from "@/features/rankings/components/TierRankingTable";
import type { ActiveRouteLocale } from "@/i18n/routing";
import { localizeRoutePath } from "@/shared/lib/seoLocales";
import { HomeAdPlacementSlot } from "./HomeAdPlacementSlot";
import { HomePatchAnalysisPreview } from "./HomePatchAnalysisPreview";
import { HomePersonalizedPerformance } from "./HomePersonalizedPerformance";
import { HomeRisingPicks } from "./HomeRisingPicks";
import { HomeTrioFinder } from "./HomeTrioFinder";
import { PatchForecastComparison } from "./PatchForecastComparison";
import styles from "./PatchHomePage.module.css";

export async function PatchHomePage({
  locale,
  currentPatch,
  homeMetaStats,
}: {
  locale: ActiveRouteLocale;
  currentPatch: string;
  homeMetaStats: HomeMetaStats;
}) {
  const t = await getTranslations({ locale, namespace: "patchHome" });
  const view = buildHomeMetaView(homeMetaStats, DEFAULT_HOME_TIER);
  const rankingsHref = localizeRoutePath("/rankings", locale);
  const latestAnalysisPatch = getPatchAnalysisVersions()[0];
  const forecastPatch = getPatchTierForecastVersions()[0];
  const forecastStats =
    latestAnalysisPatch !== FORECAST_PATCH_VERSION &&
    forecastPatch &&
    forecastPatch !== homeMetaStats.patchVersion
      ? await getPatchPageMetaStats(forecastPatch).catch(() =>
          createEmptyHomeMetaStats(forecastPatch)
        )
      : homeMetaStats;
  const patchAnalysisHref = latestAnalysisPatch
    ? localizeRoutePath(`/patch-analysis/${latestAnalysisPatch}`, locale)
    : localizeRoutePath("/patches", locale);
  const synergyHref = localizeRoutePath("/synergy-detail", locale);
  const finderPicks = [...view.rankingData.rankings]
    .sort((a, b) => b.pickRate - a.pickRate)
    .slice(0, 8)
    .map(({ characterNum, bestWeapon }) => ({ characterNum, bestWeapon }));

  return (
    <div className={`page-shell home-shell patch-home patch-home--editorial ${styles.hub}`}>
      <section className={styles.hero} aria-labelledby="home-entry-title">
        <div className={styles.heroCopy}>
          <Link className={styles.patchChip} href={patchAnalysisHref}>
            <span className={styles.patchChipVersion}>{currentPatch}</span>
            {t("read")}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
          <h1 id="home-entry-title" className={styles.heroTitle}>
            {t("entryTitle")}
          </h1>
          <p className={styles.heroBody}>{t("entryDescription")}</p>
          <div className={styles.heroActions}>
            <Link className={`home-entry__primary ${styles.primaryCta}`} href={synergyHref}>
              {t("entryCta")} <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link className={styles.secondaryCta} href={rankingsHref}>
              {t("rankingsShortcutCta")}
            </Link>
          </div>
          <p className={styles.heroMeta}>{t("welcomeLive", { patch: homeMetaStats.patchVersion })}</p>
        </div>

        <HomeTrioFinder synergyHref={synergyHref} picks={finderPicks} />
      </section>

      <HomePersonalizedPerformance
        locale={locale}
        currentPatch={homeMetaStats.patchVersion}
        homeMetaStats={homeMetaStats}
      />

      <HomeRisingPicks locale={locale} rankingData={view.rankingData} />

      {/* 광고는 DOM상 예측 앞에 두고, 모바일·태블릿 after_forecast 실험군만 CSS order로 뒤로 보낸다. */}
      <div className={styles.forecastAdGroup}>
        {canRenderAdSlot(ADSENSE_SLOTS.homeRanking) ? (
          <div className={styles.adSlot}>
            <HomeAdPlacementSlot />
          </div>
        ) : null}

        {latestAnalysisPatch === FORECAST_PATCH_VERSION ? (
          <HomePatchAnalysisPreview locale={locale} />
        ) : forecastPatch ? (
          <section className={styles.section}>
            <PatchForecastComparison
              locale={locale}
              currentPatch={forecastPatch}
              homeMetaStats={forecastStats}
              preview
            />
          </section>
        ) : null}
      </div>

      <section
        className={`home-entry__rankings ${styles.section}`}
        aria-labelledby="home-rankings-title"
      >
        <header className={styles.sectionHeading}>
          <div>
            <h2 id="home-rankings-title">{t("currentStrong")}</h2>
            <p>
              {t("patch", { patch: homeMetaStats.patchVersion })} · {t("metricLegend")}
            </p>
          </div>
          <Link href={rankingsHref}>
            {t("allRankings")} <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </header>
        <div className={styles.rankingsCard}>
          <div className={styles.rankingsPreview} inert aria-hidden="true">
            <TierRankingTable initialData={view.rankingData} />
          </div>
          <Link className={styles.rankingsMore} href={rankingsHref}>
            {t("rankingsShortcutCta")}
          </Link>
        </div>
      </section>

    </div>
  );
}
