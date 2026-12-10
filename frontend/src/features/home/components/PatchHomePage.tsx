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
import { HomeCompositionPreview } from "./HomeCompositionPreview";
import { HomePatchAnalysisPreview } from "./HomePatchAnalysisPreview";
import { HomePersonalizedPerformance } from "./HomePersonalizedPerformance";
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
  return (
    <div className={`page-shell home-shell patch-home patch-home--editorial ${styles.hub}`}>
      <HomePersonalizedPerformance
        locale={locale}
        currentPatch={homeMetaStats.patchVersion}
        homeMetaStats={homeMetaStats}
      />
      <section className="home-entry" aria-labelledby="home-entry-title">
        <header>
          <p className="patch-home__kicker">ER&amp;GG · {t("patch", { patch: currentPatch })}</p>
          <h1 id="home-entry-title">{t("welcomeTitle")}</h1>
          {canRenderAdSlot(ADSENSE_SLOTS.homeRanking) ? <HomeAdPlacementSlot /> : null}
          {latestAnalysisPatch === FORECAST_PATCH_VERSION ? (
            <HomePatchAnalysisPreview locale={locale} />
          ) : forecastPatch ? (
            <PatchForecastComparison
              locale={locale}
              currentPatch={forecastPatch}
              homeMetaStats={forecastStats}
              preview
            />
          ) : null}
          <div className="home-entry__rankings">
            <p className="home-entry__rankings-caption">
              {t("rankingsShortcutHint")} · {t("patch", { patch: homeMetaStats.patchVersion })}
            </p>
            <div className="home-entry__rankings-intro" inert aria-hidden="true">
              <TierRankingTable initialData={view.rankingData} />
            </div>
            <Link href={rankingsHref}>
              {t("rankingsShortcutCta")} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </header>
        <div className="home-entry__paths">
          <article className="home-entry__team">
            <p className="home-entry__eyebrow">{t("welcomeTeamLabel")}</p>
            <h2>{t("welcomeTeamTitle")}</h2>
            <p className="home-entry__description">{t("welcomeTeamBody")}</p>
            <div className="home-entry__combo-preview" aria-label={t("welcomeExample")}>
              <div className="home-entry__composition-result">
                <HomeCompositionPreview />
              </div>
              <Link
                className="home-entry__primary"
                href={localizeRoutePath("/synergy-detail", locale)}
              >
                {t("welcomeTeamCta")} <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
