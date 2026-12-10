"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { resolveCharacterName } from "@/features/character/lib/characterMap";
import {
  isFocusPoolPartner,
  loadPickPartners,
  loadTrioPickPartners,
  sortPickPartners,
  type PickPartner,
  type PartnerSort,
} from "@/features/synergy/lib/pickPartnerStats";
import { buildSynergyShareUrl } from "@/features/synergy/lib/synergyShare";
import { parseMinimumGamesParam } from "@/features/synergy/lib/synergyUrlState";
import { TRIO_BUCKET_PATCH } from "@/features/synergy/lib/trioStaticBuckets";
import { analytics } from "@/shared/lib/analytics";
import { useL10n } from "@/shared/providers/L10nProvider";
import { CompositionResultsControls, parseCompositionSort } from "./CompositionResultsControls";
import { CompositionResultsSkeleton } from "./CompositionResultsSkeleton";
import { getFallbackMap } from "./constants";
import { FocusPoolEmptyResults, type FocusPoolResultFilter } from "./FocusPoolResultControls";
import { SinglePartnerCard } from "./SinglePartnerCard";

export function SinglePartnerResults({
  ally,
  focus,
  focusPool,
  onReset,
  analyticsEnabled = true,
}: {
  ally: { charCode: number; weaponCode: number | null };
  focus: { charCode: number; weaponCode: number }[];
  focusPool?: FocusPoolResultFilter;
  onReset: () => void;
  analyticsEnabled?: boolean;
}) {
  const t = useTranslations("singlePartnerResults");
  const resultsT = useTranslations("synergyResults");
  const metricT = useTranslations("synergyComboCard");
  const { l10n } = useL10n();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const isWeaponScope = pathname.includes("synergy-detail");
  const charCode = ally.charCode;
  const weaponCode = ally.weaponCode;
  const requestKey = `${isWeaponScope}:${charCode}:${weaponCode ?? 0}`;
  const sort = parseCompositionSort(searchParams.get("sort"));
  const minimumGames = parseMinimumGamesParam(searchParams.get("minGames"));
  const [state, setState] = React.useState<{ key: string; data: PickPartner[]; error: boolean }>({
    key: "",
    data: [],
    error: false,
  });
  const [shareStatus, setShareStatus] = React.useState<"idle" | "copied" | "error">("idle");
  const [retry, setRetry] = React.useState(0);
  const [page, setPage] = React.useState({ key: "", count: 30 });
  const isCurrent = state.key === requestKey;
  const loading = !isCurrent;
  const focusOnly = focus.length > 0 && focusPool?.focusOnly === true;
  React.useEffect(() => {
    let cancelled = false;
    const loadPartners = isWeaponScope ? loadTrioPickPartners : loadPickPartners;
    loadPartners(charCode, weaponCode)
      .then((data) => {
        if (!cancelled) setState({ key: requestKey, data, error: false });
      })
      .catch(() => {
        if (!cancelled) setState({ key: requestKey, data: [], error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [charCode, weaponCode, requestKey, retry, isWeaponScope]);
  const recommendations = React.useMemo(
    () => sortPickPartners(isCurrent ? state.data : [], sort, minimumGames, focus, focusOnly),
    [isCurrent, state.data, sort, minimumGames, focus, focusOnly]
  );
  const lastViewed = React.useRef("");
  React.useEffect(() => {
    const key = `${requestKey}:${sort}:${minimumGames}`;
    if (
      !analyticsEnabled ||
      !isCurrent ||
      state.error ||
      recommendations.length === 0 ||
      key === lastViewed.current
    )
      return;
    lastViewed.current = key;
    analytics.synergyResultViewed({
      ally1Code: charCode,
      ally2Code: null,
      ally1WeaponCode: weaponCode,
      selectionCount: 1,
      resultCount: recommendations.length,
      sortBy: sort,
      tier: "DIAMOND+",
      patch: isWeaponScope ? TRIO_BUCKET_PATCH : "S10-S12.4",
      isWeaponScope,
    });
  }, [
    analyticsEnabled,
    charCode,
    weaponCode,
    requestKey,
    sort,
    minimumGames,
    isCurrent,
    state.error,
    recommendations.length,
    isWeaponScope,
  ]);
  const share = async () => {
    try {
      const method = typeof navigator.share === "function" ? "native" : "clipboard";
      const url = buildSynergyShareUrl(window.location.href, [charCode], method);
      if (method === "native")
        await navigator.share({ title: t("title", { ally: charName(charCode) }), url });
      else {
        await navigator.clipboard.writeText(url);
        setShareStatus("copied");
      }
      if (analyticsEnabled)
        analytics.synergyShared({
          ally1Code: charCode,
          ally2Code: null,
          scope: isWeaponScope ? "synergy_detail" : "synergy",
          method,
        });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setShareStatus("error");
    }
  };
  const listKey = `${requestKey}:${sort}:${minimumGames}:${focusOnly}:${focus.map((f) => `${f.charCode}:${f.weaponCode}`).join("|")}`;
  const visibleCount = page.key === listKey ? page.count : 30;
  const charName = (code: number) => resolveCharacterName(code, l10n, getFallbackMap());
  const changeParam = (name: "minGames" | "sort", value: string) => {
    const params = new URLSearchParams(window.location.search);
    if (value === "0") params.delete(name);
    else params.set(name, value);
    window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
    if (analyticsEnabled && name === "sort") analytics.synergySortChanged(value as PartnerSort);
  };
  const title = t("title", { ally: charName(charCode) });
  return (
    <div data-testid="single-partner-results" className="min-w-0">
      <CompositionResultsControls
        title={title}
        actions={{ onShare: share, onReset, copied: shareStatus === "copied" }}
        focusCount={focus.length}
        focusPool={focusPool}
        minimumGames={minimumGames}
        onMinimumGamesChange={(value) => changeParam("minGames", String(value))}
        sort={sort}
        onSortChange={(value) => {
          if (value !== sort) changeParam("sort", value);
        }}
        isDetail={isWeaponScope}
      />

      <div className="composition-results-body flex flex-col gap-2">
        <div className="composition-results-content">
          {loading ? (
            <CompositionResultsSkeleton />
          ) : state.error ? (
            <div role="alert" className="py-8 text-sm">
              <p>{resultsT("genericError")}</p>
              <button
                type="button"
                className="mt-3 min-h-9 rounded-md border border-[var(--color-border)] px-3"
                onClick={() => {
                  setState({ key: "", data: [], error: false });
                  setRetry((n) => n + 1);
                }}
              >
                {t("retry")}
              </button>
            </div>
          ) : recommendations.length === 0 ? (
            focusOnly && focusPool ? (
              <FocusPoolEmptyResults filter={focusPool} />
            ) : (
              <p role="status" className="py-8 text-sm text-[var(--color-muted-foreground)]">
                {minimumGames > 0 && state.data.length > 0 ? t("noSamples") : t("noData")}
              </p>
            )
          ) : (
            <div className="composition-results-list flex flex-col gap-3">
              <div
                className="composition-comparison-scroll"
                data-sort-by={sort}
                role="region"
                aria-label={title}
                tabIndex={0}
              >
                <div className="composition-comparison-heading">
                  <span className="composition-comparison-heading__identity">{t("lineup")}</span>
                  {(
                    [
                      ["winRate", "winRate"],
                      ["averageRP", "rp"],
                      ["totalGames", "games"],
                      ["averageRank", "averageRank"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => changeParam("sort", value)}
                      aria-pressed={sort === value}
                      data-active={sort === value || undefined}
                      data-sort-metric={value}
                    >
                      {metricT(label)}
                    </button>
                  ))}
                </div>
                {recommendations.slice(0, visibleCount).map((partner, index) => {
                  const inPool = isFocusPoolPartner(partner, focus);
                  return (
                    <SinglePartnerCard
                      key={`${partner.characterCode}:${partner.weaponCode}`}
                      ally={ally}
                      partner={partner}
                      rank={index + 1}
                      inPool={inPool}
                      onRecommendationClick={() => {
                        if (analyticsEnabled)
                          analytics.synergyRecommendationClicked({
                            ally1Code: charCode,
                            ally2Code: null,
                            ally1WeaponCode: weaponCode,
                            selectionCount: 1,
                            pickedCode: partner.characterCode,
                            pickedRank: index + 1,
                            sortBy: sort,
                            isWeaponScope,
                          });
                      }}
                    />
                  );
                })}
              </div>
              {visibleCount < recommendations.length && (
                <button
                  type="button"
                  onClick={() => setPage({ key: listKey, count: visibleCount + 30 })}
                  className="min-h-10 rounded-md border border-[var(--color-border)] text-sm"
                >
                  {t("showMore")}
                </button>
              )}
            </div>
          )}
        </div>
        {shareStatus === "error" && (
          <p role="status" className="text-xs">
            {resultsT("genericError")}
          </p>
        )}
        <p className="text-xs leading-5 text-[var(--color-muted-foreground)]">
          {isWeaponScope ? t("patchScope", { patch: TRIO_BUCKET_PATCH }) : t("scope")} ·{" "}
          {t("description")}
        </p>
      </div>
    </div>
  );
}
