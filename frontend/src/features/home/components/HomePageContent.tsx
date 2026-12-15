import { getTranslations } from "next-intl/server";
import type { HomeMetaStats } from "@/features/home/lib/homeMetaShared";
import {
  HOME_META_FALLBACK_PATCH,
  HOME_META_TARGET_PATCH,
  isHomeMetaTargetReady,
} from "@/features/home/lib/homeMetaShared";
import type { RankingResponse } from "@/features/rankings/lib/ranking";
import type { SnapshotPointer } from "@/features/season-recap/lib/seasonSnapshot";
import type { ActiveRouteLocale } from "@/i18n/routing";
import { localizeRoutePath } from "@/shared/lib/seoLocales";
import { HomeDashboardSections } from "./HomeDashboardSections";
import "@/features/rankings/components/rankings-redesign.css";

interface HomePageContentProps {
  locale: ActiveRouteLocale;
  patches: string[];
  currentPatch: string;
  homeMetaStats: HomeMetaStats;
  rankingData: RankingResponse;
  snapshotPointer: SnapshotPointer | null;
}

export async function HomePageContent({
  locale,
  patches,
  currentPatch,
  homeMetaStats,
  rankingData,
  snapshotPointer,
}: HomePageContentProps) {
  const t = await getTranslations({ locale, namespace: "home" });
  const defaultPatch = patches[0] ?? "";
  const rankingGames = rankingData.rankings.reduce((sum, row) => sum + row.totalGames, 0);
  const collectedGames = homeMetaStats.collectedGames ?? 0;
  const hasRankingData = rankingData.rankings.length > 0 && rankingGames > 0;
  const isCollectionReady =
    homeMetaStats.patchVersion !== HOME_META_TARGET_PATCH || isHomeMetaTargetReady(collectedGames);
  const fallbackPatch = currentPatch || defaultPatch || HOME_META_FALLBACK_PATCH;
  const isPreseasonPreparing = currentPatch === "12.0";
  const isCollectionPending = !isPreseasonPreparing && !isCollectionReady;
  const isPreparing = isPreseasonPreparing || isCollectionPending;
  const showHomeStats = hasRankingData && !isPreparing;

  return (
    <div className="page-shell rankings-redesign flex flex-col gap-2 sm:gap-2.5 max-w-[1400px] mx-auto w-full px-2 py-2 sm:px-4 sm:py-3 min-w-0">
      {showHomeStats ? (
        <HomeDashboardSections
          key={snapshotPointer?.version ?? defaultPatch}
          snapshotPointer={snapshotPointer}
          patches={patches}
          homeMetaStats={homeMetaStats}
          defaultPatch={defaultPatch}
          rankingOnly
        />
      ) : (
        <section
          className="home-empty-index rounded-lg border border-[var(--studio-rule)] bg-[var(--studio-surface)] p-6"
          aria-labelledby="home-empty-title"
        >
          <div className="home-empty-index__copy">
            <p>
              {isPreseasonPreparing
                ? t("preparing.kicker")
                : isCollectionPending
                  ? t("collecting.kicker", { patch: fallbackPatch })
                  : t("fallback.kicker", { patch: fallbackPatch })}
            </p>
            <h2 id="home-empty-title">
              {isPreseasonPreparing
                ? t("preparing.title")
                : isCollectionPending
                  ? t("collecting.title")
                  : t("fallback.title")}
            </h2>
            <span>
              {isPreseasonPreparing
                ? t("preparing.body")
                : isCollectionPending
                  ? t("collecting.body")
                  : t("fallback.body")}
            </span>
          </div>
          <nav className="home-empty-index__links" aria-label={t("title")}>
            {[
              {
                href: localizeRoutePath("/character/1", locale),
                label: t("fallback.characterCta"),
              },
              { href: localizeRoutePath("/synergy-detail", locale), label: t("guide.comboTitle") },
              { href: localizeRoutePath("/patches", locale), label: t("fallback.patchCta") },
              {
                href: localizeRoutePath("/methodology", locale),
                label: t("fallback.methodologyCta"),
              },
            ].map((link, index) => (
              <a key={link.href} href={link.href}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <strong>{link.label}</strong>
              </a>
            ))}
          </nav>
        </section>
      )}
    </div>
  );
}
