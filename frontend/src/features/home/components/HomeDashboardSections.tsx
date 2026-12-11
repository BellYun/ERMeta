"use client";

import { useFormatter, useTranslations } from "next-intl";
import * as React from "react";
import {
  ADSENSE_SLOT_RESERVATIONS,
  ADSENSE_SLOTS,
  canRenderAdSlot,
} from "@/features/ads/components/adsenseConfig";
import { AdSlot } from "@/features/ads/components/AdSlot";
import { FilterProvider, useFilter } from "@/features/home/components/FilterContext";
import { GlobalFilter } from "@/features/home/components/GlobalFilter";
import { HomeFilterAside } from "@/features/home/components/HomeFilterAside";
import { HoneyPicksSection } from "@/features/home/components/HoneyPicksSection";
import {
  buildHomeMetaView,
  createEmptyHomeMetaStats,
  type HomeMetaStats,
} from "@/features/home/lib/homeMetaShared";
import { loadHomeMetaSnapshot } from "@/features/home/lib/homeMetaSnapshot";
import { RankingsHeader } from "@/features/rankings/components/RankingsHeader";
import { TierRankingTable } from "@/features/rankings/components/TierRankingTable";
import {
  seedRemoteSnapshotPointer,
  type SnapshotPointer,
  seasonSnapshotCacheTtlMs,
} from "@/features/season-recap/lib/seasonSnapshot";

interface HomeDashboardSectionsProps {
  patches: string[];
  homeMetaStats: HomeMetaStats;
  defaultPatch: string;
  rankingOnly?: boolean;
  snapshotPointer?: SnapshotPointer | null;
}

const DeferredHoneyPicksSection = React.memo(HoneyPicksSection);
const DeferredTierRankingTable = React.memo(TierRankingTable);

function HomeDashboardSectionsBody({
  homeMetaStats,
  defaultPatch,
  rankingOnly = false,
  snapshotPointer,
}: Omit<HomeDashboardSectionsProps, "patches">) {
  const t = useTranslations("home");
  const format = useFormatter();
  const { patch, tier } = useFilter();
  const selectedPatch = patch || defaultPatch;
  const isPreseasonPatch = selectedPatch === "11.0";
  const [statsByPatch, setStatsByPatch] = React.useState<Record<string, HomeMetaStats>>(() => ({
    [homeMetaStats.patchVersion]: homeMetaStats,
  }));
  const expiresByPatch = React.useRef<Record<string, number>>({});
  const [statsError, setStatsError] = React.useState<string | null>(null);
  const selectedStats = statsByPatch[selectedPatch];

  React.useEffect(() => {
    if (snapshotPointer) seedRemoteSnapshotPointer(snapshotPointer);
    expiresByPatch.current[homeMetaStats.patchVersion] = Date.now() + seasonSnapshotCacheTtlMs;
  }, [snapshotPointer, homeMetaStats]);

  React.useEffect(() => {
    setStatsError(null);
    if (!selectedPatch || expiresByPatch.current[selectedPatch] > Date.now()) return;

    let cancelled = false;

    loadHomeMetaSnapshot(selectedPatch)
      .then((stats) => {
        if (cancelled) return;
        expiresByPatch.current[stats.patchVersion] = Date.now() + seasonSnapshotCacheTtlMs;
        setStatsByPatch((current) => {
          const existing = current[stats.patchVersion];
          if (existing && (existing.collectedGames ?? 0) > (stats.collectedGames ?? 0)) {
            return current;
          }
          return { ...current, [stats.patchVersion]: stats };
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setStatsError(err instanceof Error ? err.message : "데이터를 불러오지 못했습니다.");
      });

    return () => {
      cancelled = true;
    };
  }, [selectedPatch]);

  const computedView = React.useMemo(() => {
    const view = buildHomeMetaView(selectedStats ?? createEmptyHomeMetaStats(selectedPatch), tier);
    return {
      honeyPicks: view.honeyPicks,
      rankingData: view.rankingData,
      honeyPatchVersion: view.rankingData.patchVersion,
    };
  }, [selectedPatch, selectedStats, tier]);

  const sampleCount = computedView.rankingData.rankings.reduce(
    (total, row) => total + row.totalGames,
    0
  );
  const isLoading = !selectedStats && !statsError;

  const ESTIMATED_PARTICIPANTS_PER_MATCH = 21;
  const collectedGames = selectedStats?.collectedGames ?? homeMetaStats.collectedGames ?? 0;
  const trackedMatches =
    collectedGames > 0
      ? new Intl.NumberFormat("en-US").format(
          Math.round(collectedGames / ESTIMATED_PARTICIPANTS_PER_MATCH)
        )
      : "";

  if (rankingOnly) {
    return (
      <div className="flex flex-col gap-2 sm:gap-2.5 w-full min-w-0">
        <RankingsHeader
          sampleCount={sampleCount}
          trackedMatches={trackedMatches}
          previousPatch={selectedStats?.previousPatch ?? null}
          isLoading={isLoading}
        />

        {isPreseasonPatch ? (
          <p className="p-2 text-xs text-[var(--studio-muted)] bg-[var(--studio-surface)] border border-[var(--studio-rule)] rounded-[6px]">
            {t("preseasonNotice")}
          </p>
        ) : null}
        {isLoading ? (
          <p
            className="p-2 text-xs text-[var(--studio-muted)] bg-[var(--studio-surface)] border border-[var(--studio-rule)] rounded-[6px]"
            role="status"
          >
            {t("analysis.loading")}
          </p>
        ) : null}
        {statsError ? (
          <p
            className="p-2 text-xs text-[var(--color-danger)] bg-[var(--studio-surface)] border border-[var(--studio-rule)] rounded-[6px]"
            role="alert"
          >
            {t("analysis.error")}
          </p>
        ) : null}

        {canRenderAdSlot(ADSENSE_SLOTS.homeRanking) ? (
          <AdSlot
            slot={ADSENSE_SLOTS.homeRanking}
            slotName="home_ranking"
            className="home-data-ad px-3 py-2 sm:px-4"
            reservation={ADSENSE_SLOT_RESERVATIONS.contentHorizontal}
          />
        ) : null}

        <section className="w-full min-w-0" aria-label={t("rankingTitle")} aria-busy={isLoading}>
          {selectedStats && !statsError ? (
            <DeferredTierRankingTable initialData={computedView.rankingData} />
          ) : null}
        </section>
      </div>
    );
  }

  return (
    <div className="home-dashboard">
      {canRenderAdSlot(ADSENSE_SLOTS.homeRanking) ? (
        <AdSlot
          slot={ADSENSE_SLOTS.homeRanking}
          slotName="home_ranking"
          className="home-data-ad px-3 py-2.5 sm:px-4"
          reservation={ADSENSE_SLOT_RESERVATIONS.contentHorizontal}
        />
      ) : null}
      <section
        id="home-mobile-filter"
        className="home-analysis-context"
        aria-label={t("analysis.conditions")}
      >
        <div className="home-analysis-context__controls">
          <h2>{t("analysis.conditions")}</h2>
          <div id="home-top-filter">
            <GlobalFilter />
          </div>
        </div>
        <dl className="home-analysis-context__facts" aria-live="polite" aria-busy={isLoading}>
          <div>
            <dt>{t("analysis.sample")}</dt>
            <dd>{selectedStats && !statsError ? format.number(sampleCount) : "—"}</dd>
          </div>
          <div>
            <dt>{t("analysis.comparison")}</dt>
            <dd>{selectedStats?.previousPatch ?? "—"}</dd>
          </div>
          <div className="home-analysis-context__note">
            <dt>{t("analysis.reading")}</dt>
            <dd>{t("analysis.sampleNote")}</dd>
          </div>
        </dl>
        {isPreseasonPatch ? <p className="home-analysis-notice">{t("preseasonNotice")}</p> : null}
        {isLoading ? (
          <p className="home-analysis-notice" role="status">
            {t("analysis.loading")}
          </p>
        ) : null}
        {statsError ? (
          <p className="home-analysis-notice text-[var(--color-danger)]" role="alert">
            {t("analysis.error")}
          </p>
        ) : null}
      </section>

      <HomeFilterAside anchorId="home-top-filter" />

      <section
        className="home-data-section home-data-section--ranking"
        aria-labelledby="home-ranking-title"
        aria-busy={isLoading}
      >
        <div className="home-section-header home-analysis-heading">
          <div>
            <h2 id="home-ranking-title" className="dashboard-section-title">
              {t("rankingTitle")}
            </h2>
            <p>{t("rankingDescription")}</p>
          </div>
          {!rankingOnly && (
            <a href="#home-risers">
              {t("analysis.viewChanges")} <span aria-hidden="true">↓</span>
            </a>
          )}
        </div>
        {selectedStats && !statsError ? (
          <DeferredTierRankingTable initialData={computedView.rankingData} />
        ) : null}
      </section>

      {!rankingOnly && (
        <section
          id="home-risers"
          className="home-data-section home-data-section--risers"
          aria-labelledby="home-risers-title"
          aria-busy={isLoading}
        >
          <div className="home-section-header home-analysis-heading">
            <div>
              <h2 id="home-risers-title" className="dashboard-section-title">
                {t("honeyPicksTitle")}
              </h2>
              <p>{t("topFiveCaption")}</p>
            </div>
          </div>
          {selectedStats && !statsError ? (
            <DeferredHoneyPicksSection
              initialData={computedView.honeyPicks}
              initialPatchVersion={computedView.honeyPatchVersion}
            />
          ) : null}
        </section>
      )}
    </div>
  );
}

export function HomeDashboardSections(props: HomeDashboardSectionsProps) {
  return (
    <FilterProvider initialPatches={props.patches}>
      <HomeDashboardSectionsBody
        homeMetaStats={props.homeMetaStats}
        defaultPatch={props.defaultPatch}
        rankingOnly={props.rankingOnly}
        snapshotPointer={props.snapshotPointer}
      />
    </FilterProvider>
  );
}
