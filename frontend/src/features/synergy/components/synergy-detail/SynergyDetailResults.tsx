"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { Users } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import detailPairSnapshot from "@/data/trio-detail-pairs-snapshot.json";
import { useTraitNames } from "@/features/character/hooks/useTraitNames";
import {
  buildCompositionAffinityKey,
  type CompositionAffinityEvidence,
  type CompositionAffinityMemberInput,
} from "@/features/character/lib/characterAffinityComposition";
import { resolveCharacterName } from "@/features/character/lib/characterMap";
import { comparePerformanceTierStats } from "@/features/character/lib/tierScoring";
import { resolveWeaponName } from "@/features/character/lib/weaponMap";
import { useFocusCharWeapons } from "@/features/synergy/hooks/useFocusCharWeapons";
import { loadCompositionAffinity } from "@/features/synergy/lib/compositionAffinitySnapshot";
import { buildSynergyShareUrl } from "@/features/synergy/lib/synergyShare";
import { parseMinimumGamesParam } from "@/features/synergy/lib/synergyUrlState";
import { loadSnapshotCoreVariants, snapshotTrioKey } from "@/features/synergy/lib/trioCoreSnapshot";
import {
  getTrioWeaponAnchors,
  loadTrioWeaponBucket,
  TRIO_BUCKET_PATCH,
} from "@/features/synergy/lib/trioStaticBuckets";
import {
  groupTrioCoreVariants,
  groupTrioWeaponResults,
  isFocusPoolCombo,
  prioritizeFocusGroups,
} from "@/features/synergy/lib/trioWeaponGrouping";
import {
  filterTrioWeaponTuples,
  trioWeaponTupleToResult,
} from "@/features/synergy/lib/trioWeaponTuple";
import { analytics, type SynergySortBy } from "@/shared/lib/analytics";
import { isMobileDevice } from "@/shared/lib/device";
import { recordFeedbackBreadcrumb, setFeedbackContextState } from "@/shared/lib/feedbackContext";
import {
  FetchHttpError,
  FetchRetriesExhaustedError,
  fetchWithRetry,
} from "@/shared/lib/fetchWithRetry";
import { useL10n } from "@/shared/providers/L10nProvider";
import { SectionErrorBoundary } from "@/shared/ui/SectionErrorBoundary";
import { CompositionResultsControls, parseCompositionSort } from "../CompositionResultsControls";
import { CompositionResultsSkeleton } from "../CompositionResultsSkeleton";
import { getFallbackMap } from "../constants";
import { FocusPoolEmptyResults, type FocusPoolResultFilter } from "../FocusPoolResultControls";
import { SinglePartnerResults } from "../SinglePartnerResults";
import {
  ComboWeaponCard,
  ENABLE_COMPOSITION_ANALYSIS,
  getGroupCompositionAnalysisMembers,
  type GroupedCombo,
} from "./ComboWeaponCard";
import {
  scheduleSpeculativeCompositionAnalysis,
  type SpeculationInvalidationReason,
} from "./speculativeCompositionAnalysis";
import {
  type AllySelection,
  buildSynergyFunnelContext,
  useSelectedAllies,
  useSynergyDetailSelection,
} from "./SynergyDetailSelectionStore";
import type { TrioWeaponResult, SortBy } from "./types";

const MIN_MEANINGFUL_GAMES = 10;
// 접힌 카드 실측 높이(약 67px)와 행 하단 여백을 합친 값이다.
// 펼친 높이는 ResizeObserver가 즉시 보정하므로 초기 추정치는 접힌 상태에 맞춰야
// 모바일에서 아직 측정하지 않은 행 때문에 긴 빈 공간과 스크롤 점프가 생기지 않는다.
const VIRTUAL_CARD_ESTIMATE = 76;
const VISIBLE_RESULTS_STEP = 30;
const RESULT_QUERY_DEBOUNCE_MS = 50;
const RESULT_CARD_OVERSCAN = 3;

const detailPairKeys = new Set(detailPairSnapshot.pairs);

function getGroupAffinityMembers(group: GroupedCombo): CompositionAffinityMemberInput[] {
  return [
    { characterCode: group.character1, weapon: group.weaponType1 },
    { characterCode: group.character2, weapon: group.weaponType2 },
    { characterCode: group.character3, weapon: group.weaponType3 },
  ];
}

function sortAllyPair<T extends { charCode: number }>(allies: T[]): T[] {
  return [...allies].sort((a, b) => a.charCode - b.charCode);
}

function getAllyQueryKey(allies: AllySelection[]) {
  return sortAllyPair(allies)
    .map((ally) => `${ally.charCode}:${ally.weaponCode ?? 0}`)
    .join("|");
}

async function fetchDetailRows(
  allies: AllySelection[],
  useTrioSnapshot: boolean,
  signal: AbortSignal
) {
  if (useTrioSnapshot || allies.some(({ weaponCode }) => weaponCode !== null)) {
    // Prefer the first selected weapon so changing the other ally reuses its file.
    const [anchor] = allies
      .map(({ charCode, weaponCode }) => ({
        charCode,
        weapons: getTrioWeaponAnchors(charCode, weaponCode),
      }))
      .sort((a, b) => a.weapons.length - b.weapons.length);
    if (!anchor) return [];
    const buckets = await Promise.all(
      anchor.weapons.map((weapon) => loadTrioWeaponBucket(anchor.charCode, weapon))
    );
    return filterTrioWeaponTuples(buckets.flat(), allies)
      .slice(0, 5000)
      .map(trioWeaponTupleToResult);
  }

  const key = sortAllyPair(allies)
    .map(({ charCode }) => charCode)
    .join("-");
  if (!detailPairKeys.has(key)) return [];

  const { results } = await fetchWithRetry<{ results: TrioWeaponResult[] }>(
    `/data/trio-detail-pairs/${detailPairSnapshot.version}/${key}.json`,
    { signal }
  );
  return results;
}

async function fetchCoreVariantRows(
  allies: AllySelection[],
  group: GroupedCombo,
  signal?: AbortSignal
) {
  const trios = new Map(group.traitVariants.map((variant) => [snapshotTrioKey(variant), variant]));
  const results = await Promise.all(
    [...trios.values()].map((variant) => loadSnapshotCoreVariants(variant, allies, signal))
  );
  const rows = results.flat();
  return groupTrioCoreVariants(rows.length > 0 ? rows : group.traitVariants);
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

function buildResultVersion(selectionKey: string, groups: GroupedCombo[]): string {
  let hash = 2166136261;
  const append = (value: string | number) => {
    const text = String(value);
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    hash ^= 124;
    hash = Math.imul(hash, 16777619);
  };

  append(selectionKey);
  for (const group of groups) {
    append(group.character1);
    append(group.weaponType1);
    append(group.character2);
    append(group.weaponType2);
    append(group.character3);
    append(group.weaponType3);
    append(group.totalGames);
    append(group.winRate);
    append(group.averageRP);
    append(group.averageRank);
  }

  return `${selectionKey}:${groups.length}:${(hash >>> 0).toString(36)}`;
}

export interface SynergyDetailPreviewState {
  groups: GroupedCombo[];
  loading: boolean;
  error: string | null;
}

interface SynergyDetailResultsProps {
  focusPool?: FocusPoolResultFilter;
  renderPreview?: (state: SynergyDetailPreviewState) => React.ReactNode;
}

export function SynergyDetailResults({ focusPool, renderPreview }: SynergyDetailResultsProps = {}) {
  const allies = useSelectedAllies();
  const analyticsEnabled = useSynergyDetailSelection((state) => state.analyticsEnabled);
  const setAllies = useSynergyDetailSelection((state) => state.setAllies);
  const { focusCharWeapons } = useFocusCharWeapons();
  const pathname = usePathname();
  if (allies.length === 1) {
    return (
      <SinglePartnerResults
        ally={allies[0]}
        analyticsEnabled={analyticsEnabled}
        focus={focusCharWeapons}
        focusPool={focusPool}
        onReset={() => {
          setAllies([null, null], "direct_selection");
          const params = new URLSearchParams(window.location.search);
          ["ally1", "w1", "ally2", "w2", "a", "b"].forEach((key) => params.delete(key));
          window.history.replaceState(null, "", `${pathname}${params.size ? `?${params}` : ""}`);
        }}
      />
    );
  }
  return <TrioSynergyDetailResults focusPool={focusPool} renderPreview={renderPreview} />;
}

function TrioSynergyDetailResults({ focusPool, renderPreview }: SynergyDetailResultsProps) {
  "use no memo";
  const { l10n } = useL10n();
  const t = useTranslations("synergyResults");
  const interactiveT = useTranslations("synergyInteractive");
  const metricT = useTranslations("synergyComboCard");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const useTrioSnapshot = pathname.includes("synergy-detail");
  const { focusCharWeapons } = useFocusCharWeapons();
  const focusOnly = focusCharWeapons.length > 0 && focusPool?.focusOnly === true;
  const selectedAllies = useSelectedAllies();
  const resultAllies = React.useDeferredValue(selectedAllies);
  const setAllies = useSynergyDetailSelection((state) => state.setAllies);
  const selectionSource = useSynergyDetailSelection((state) => state.selectionSource);
  const resultSelectionSource = React.useDeferredValue(selectionSource);
  const analyticsEnabled = useSynergyDetailSelection((state) => state.analyticsEnabled);

  const resultCharCodes = React.useMemo(() => resultAllies.map((a) => a.charCode), [resultAllies]);

  /**
   * 모바일 탭 지연 해소 핵심:
   * - WeaponAllySelector는 scoped store를 직접 구독해 슬롯/셀을 즉시 갱신한다.
   * - 결과 패널도 최신 선택 snapshot을 구독하지만, fetch와 카드 재조정은
   *   useDeferredValue가 유지하는 이전 snapshot을 사용해 비긴급 경로로 분리한다.
   * - URL은 store와 동기화되지만 결과 렌더의 source of truth로 사용하지 않는다.
   */
  const urlSortBy = React.useMemo(
    () => parseCompositionSort(searchParams.get("sort")),
    [searchParams]
  );
  const urlMinimumGames = React.useMemo(
    () => parseMinimumGamesParam(searchParams.get("minGames")),
    [searchParams]
  );
  const [sortBy, setSortBy] = React.useState<SortBy>(urlSortBy);
  const [minimumGames, setMinimumGames] = React.useState(urlMinimumGames);

  React.useEffect(() => setSortBy(urlSortBy), [urlSortBy]);
  React.useEffect(() => setMinimumGames(urlMinimumGames), [urlMinimumGames]);

  const [queryAllies, setQueryAllies] = React.useState<AllySelection[]>(resultAllies);
  const [resultsState, setResultsState] = React.useState<{
    data: TrioWeaponResult[];
    error: unknown;
    loading: boolean;
    queryKey: string;
  }>(() => ({
    data: [],
    error: null,
    loading: resultAllies.length > 0,
    queryKey: "",
  }));
  const [visibleCount, setVisibleCount] = React.useState(VISIBLE_RESULTS_STEP);

  React.useEffect(() => {
    if (resultAllies.length === 0) {
      setQueryAllies([]);
      return;
    }

    const timerId = setTimeout(() => {
      const nextKey = getAllyQueryKey(resultAllies);
      setQueryAllies((prev) => (getAllyQueryKey(prev) === nextKey ? prev : resultAllies));
    }, RESULT_QUERY_DEBOUNCE_MS);

    return () => clearTimeout(timerId);
  }, [resultAllies]);

  React.useEffect(() => {
    if (queryAllies.length === 0) {
      setResultsState({ data: [], error: null, loading: false, queryKey: "" });
      return;
    }

    let cancelled = false;
    const requestKey = getAllyQueryKey(queryAllies);
    const controller = new AbortController();
    setResultsState((prev) => ({ ...prev, error: null, loading: true }));
    recordFeedbackBreadcrumb({
      type: "network",
      name: "synergy_detail_request_started",
      metadata: { queryKey: requestKey },
    });

    fetchDetailRows(queryAllies, useTrioSnapshot, controller.signal)
      .then((data) => {
        if (cancelled) return;
        React.startTransition(() => {
          setResultsState({ data, error: null, loading: false, queryKey: requestKey });
        });
        recordFeedbackBreadcrumb({
          type: "network",
          name: "synergy_detail_request_succeeded",
          metadata: { resultCount: data.length },
        });
      })
      .catch((err: unknown) => {
        if (cancelled || isAbortError(err)) return;
        setResultsState({ data: [], error: err, loading: false, queryKey: requestKey });
        recordFeedbackBreadcrumb({
          type: "network",
          name: "synergy_detail_request_failed",
          metadata: { errorName: err instanceof Error ? err.name : "UnknownError" },
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [queryAllies, useTrioSnapshot]);

  const resultAlliesKey = React.useMemo(() => getAllyQueryKey(resultAllies), [resultAllies]);
  const queryAlliesKey = React.useMemo(() => getAllyQueryKey(queryAllies), [queryAllies]);
  const isQueryAlliesPending = resultAllies.length > 0 && resultAlliesKey !== queryAlliesKey;
  const showLoading = isQueryAlliesPending || resultsState.loading;
  const results = React.useMemo(
    () => (isQueryAlliesPending ? [] : resultsState.data),
    [isQueryAlliesPending, resultsState.data]
  );
  const error = React.useMemo(() => {
    const err = resultsState.error;
    if (!err || resultAllies.length === 0 || isQueryAlliesPending) return null;
    if (err instanceof DOMException && err.name === "TimeoutError") return t("timeout");
    if (err instanceof FetchRetriesExhaustedError) return t("genericError");
    if (err instanceof FetchHttpError) {
      const body = err.body as { error?: string } | null;
      return body?.error ?? t("genericError");
    }
    return err instanceof Error ? err.message : t("genericError");
  }, [resultAllies.length, isQueryAlliesPending, resultsState.error, t]);
  const [copied, setCopied] = React.useState(false);
  const resultsScrollRef = React.useRef<HTMLDivElement>(null);
  const virtualListRef = React.useRef<HTMLDivElement>(null);
  const [virtualScrollMargin, setVirtualScrollMargin] = React.useState(0);
  const traitNames = useTraitNames(l10n);

  const getCharName = React.useCallback(
    (code: number) => resolveCharacterName(code, l10n, getFallbackMap()),
    [l10n]
  );
  const getWeaponName = React.useCallback((code: number) => resolveWeaponName(code, l10n), [l10n]);
  const getTraitName = React.useCallback((code: number) => traitNames[code] ?? null, [traitNames]);
  const matchesFocusPool = React.useCallback(
    (group: GroupedCombo) => isFocusPoolCombo(group, resultCharCodes, focusCharWeapons),
    [resultCharCodes, focusCharWeapons]
  );

  // Two-level aggregation + focus-priority sorting — deferred 기반
  const rankedGroups = React.useMemo(() => {
    if (resultAllies.length === 0) return [];

    // Group by character+weapon (Level 1)
    const grouped = groupTrioWeaponResults(results);
    const filteredBySample =
      minimumGames > 0 ? grouped.filter((group) => group.totalGames >= minimumGames) : grouped;

    // Sort
    if (sortBy === "tierScore") {
      filteredBySample.sort(comparePerformanceTierStats);
    } else if (sortBy === "averageRP") {
      filteredBySample.sort((a, b) => b.averageRP - a.averageRP);
    } else if (sortBy === "winRate") {
      filteredBySample.sort((a, b) => b.winRate - a.winRate);
    } else if (sortBy === "averageRank") {
      filteredBySample.sort((a, b) => a.averageRank - b.averageRank);
    } else {
      filteredBySample.sort((a, b) => b.totalGames - a.totalGames);
    }

    return sortBy === "totalGames"
      ? filteredBySample
      : [
          ...filteredBySample.filter((group) => group.totalGames >= MIN_MEANINGFUL_GAMES),
          ...filteredBySample.filter((group) => group.totalGames < MIN_MEANINGFUL_GAMES),
        ];
  }, [results, resultAllies.length, minimumGames, sortBy]);

  const recommendations = React.useMemo(
    () =>
      focusCharWeapons.length > 0
        ? prioritizeFocusGroups(rankedGroups, matchesFocusPool, focusOnly)
        : rankedGroups,
    [rankedGroups, matchesFocusPool, focusOnly, focusCharWeapons.length]
  );

  const feedbackStatus =
    resultAllies.length === 0
      ? "idle"
      : showLoading
        ? "loading"
        : error
          ? "error"
          : recommendations.length > 0
            ? "ready"
            : "empty";

  React.useEffect(
    () =>
      setFeedbackContextState("synergy_detail_results", {
        ally1Code: resultCharCodes[0] ?? null,
        ally2Code: resultCharCodes[1] ?? null,
        sortBy,
        minimumGames,
        status: feedbackStatus,
        resultCount: recommendations.length,
      }),
    [feedbackStatus, minimumGames, recommendations.length, resultCharCodes, sortBy]
  );

  const resultVersion = React.useMemo(
    () => buildResultVersion(resultsState.queryKey, recommendations),
    [resultsState.queryKey, recommendations]
  );
  const immediateSelectionKey = React.useMemo(
    () => (ENABLE_COMPOSITION_ANALYSIS ? getAllyQueryKey(selectedAllies) : ""),
    [selectedAllies]
  );
  const isSelectionDeferred = immediateSelectionKey !== resultAlliesKey;
  const speculationContextKey = ENABLE_COMPOSITION_ANALYSIS
    ? `${immediateSelectionKey}::${resultVersion}`
    : "";
  const mountedRef = React.useRef(false);
  const liveSelectionKeyRef = React.useRef(immediateSelectionKey);
  const liveSpeculationContextRef = React.useRef(speculationContextKey);

  React.useLayoutEffect(() => {
    if (!ENABLE_COMPOSITION_ANALYSIS) return;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  React.useLayoutEffect(() => {
    if (!ENABLE_COMPOSITION_ANALYSIS) return;
    liveSelectionKeyRef.current = immediateSelectionKey;
    liveSpeculationContextRef.current = speculationContextKey;
  }, [immediateSelectionKey, speculationContextKey]);

  const visibleResetKey = React.useMemo(() => {
    const allyKey = resultAllies
      .filter((ally): ally is NonNullable<typeof ally> => ally !== null)
      .map((ally) => `${ally.charCode}:${ally.weaponCode ?? 0}`)
      .join("|");
    const focusKey = focusCharWeapons
      .map((focus) => `${focus.charCode}:${focus.weaponCode}`)
      .join("|");
    return `${allyKey}::${focusKey}::${sortBy}::${minimumGames}::${focusOnly}`;
  }, [resultAllies, focusCharWeapons, minimumGames, sortBy, focusOnly]);

  React.useEffect(() => {
    setVisibleCount(VISIBLE_RESULTS_STEP);
  }, [visibleResetKey]);

  const visibleRecommendations = React.useMemo(
    () => recommendations.slice(0, visibleCount),
    [recommendations, visibleCount]
  );
  const hasMoreRecommendations = visibleRecommendations.length < recommendations.length;
  const [affinityEvidenceByKey, setAffinityEvidenceByKey] = React.useState<
    Record<string, CompositionAffinityEvidence>
  >({});

  React.useEffect(() => {
    if (!ENABLE_COMPOSITION_ANALYSIS || visibleRecommendations.length === 0) return;

    const combos = visibleRecommendations
      .map(getGroupAffinityMembers)
      .filter((members) => members.every((member) => member.weapon > 0));
    if (combos.length === 0) return;

    const controller = new AbortController();
    loadCompositionAffinity(combos, locale, controller.signal)
      .then((results) => {
        if (controller.signal.aborted) return;
        React.startTransition(() => {
          setAffinityEvidenceByKey((current) => ({ ...current, ...results }));
        });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("[synergy-detail] composition affinity snapshot failed", error);
      });

    return () => controller.abort();
  }, [locale, visibleRecommendations]);

  const topRecommendation = ENABLE_COMPOSITION_ANALYSIS ? (recommendations[0] ?? null) : null;
  const topRecommendationMembers = React.useMemo(
    () => (topRecommendation ? getGroupCompositionAnalysisMembers(topRecommendation) : null),
    [topRecommendation]
  );
  const topAffinityEvidence = topRecommendationMembers
    ? affinityEvidenceByKey[
        buildCompositionAffinityKey(
          topRecommendationMembers.map((member) => ({
            characterCode: member.character,
            weapon: member.weapon,
          }))
        )
      ]
    : undefined;

  React.useEffect(() => {
    // A+B+C 형태로 후보가 하나로 결정되는 pair recommendation만 MVP 대상으로 삼는다.
    if (
      !ENABLE_COMPOSITION_ANALYSIS ||
      !analyticsEnabled ||
      showLoading ||
      isSelectionDeferred ||
      resultAllies.length !== 2 ||
      !topRecommendationMembers ||
      topRecommendationMembers.filter((member) => !resultCharCodes.includes(member.character))
        .length !== 1
    ) {
      return;
    }

    const scheduledSelectionKey = immediateSelectionKey;
    const scheduledContextKey = speculationContextKey;
    const speculation = scheduleSpeculativeCompositionAnalysis({
      members: topRecommendationMembers,
      affinityEvidence: topAffinityEvidence,
      candidateRank: 1,
      source: "synergy_detail",
      generation: scheduledContextKey,
      isCurrent: () =>
        mountedRef.current &&
        liveSelectionKeyRef.current === scheduledSelectionKey &&
        liveSpeculationContextRef.current === scheduledContextKey,
    });

    return () => {
      const reason: SpeculationInvalidationReason = !mountedRef.current
        ? "unmounted"
        : liveSelectionKeyRef.current !== scheduledSelectionKey
          ? "selection_changed"
          : "new_generation";
      speculation.cancel(reason);
    };
  }, [
    immediateSelectionKey,
    isSelectionDeferred,
    resultAllies.length,
    resultCharCodes,
    showLoading,
    speculationContextKey,
    topAffinityEvidence,
    topRecommendationMembers,
    analyticsEnabled,
  ]);

  const replaceSearchParams = React.useCallback(
    (params: URLSearchParams) => {
      const nextUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
      window.history.replaceState(null, "", nextUrl);
    },
    [pathname]
  );

  const clearAllies = React.useCallback(() => {
    setAllies([null, null], "direct_selection");
    const params = new URLSearchParams(window.location.search);
    ["ally1", "w1", "ally2", "w2", "a", "b"].forEach((key) => params.delete(key));
    replaceSearchParams(params);
    recordFeedbackBreadcrumb({
      type: "state",
      name: "synergy_detail_allies_reset_committed",
    });
  }, [replaceSearchParams, setAllies]);

  const updateSortBy = React.useCallback(
    (nextSortBy: SortBy) => {
      if (nextSortBy === sortBy) return;
      setSortBy(nextSortBy);
      const params = new URLSearchParams(window.location.search);
      params.set("sort", nextSortBy);
      replaceSearchParams(params);
      analytics.synergySortChanged(nextSortBy);
    },
    [replaceSearchParams, sortBy]
  );

  const updateMinimumGames = React.useCallback(
    (nextMinimumGames: number) => {
      if (nextMinimumGames === minimumGames) return;
      setMinimumGames(nextMinimumGames);
      const params = new URLSearchParams(window.location.search);
      if (nextMinimumGames === 0) params.delete("minGames");
      else params.set("minGames", String(nextMinimumGames));
      replaceSearchParams(params);
    },
    [minimumGames, replaceSearchParams]
  );

  // synergy_result_viewed — 같은 (ally1,ally2,sortBy) 조합은 중복 fire 금지
  const lastViewedKeyRef = React.useRef<string | null>(null);
  const explorationDepthRef = React.useRef(0);
  const funnelStateRef = React.useRef<{
    viewed: boolean;
    openedDetail: boolean;
    ally1Code: number | null;
    ally2Code: number | null;
    resultCount: number;
    sortBy: SynergySortBy;
    explorationDepth: number;
  }>({
    viewed: false,
    openedDetail: false,
    ally1Code: null,
    ally2Code: null,
    resultCount: 0,
    sortBy: "tierScore",
    explorationDepth: 0,
  });

  React.useEffect(() => {
    if (
      !analyticsEnabled ||
      showLoading ||
      resultAllies.length === 0 ||
      recommendations.length === 0
    )
      return;
    const a1 = resultCharCodes[0] ?? null;
    const a2 = resultCharCodes[1] ?? null;
    const funnelContext = buildSynergyFunnelContext(
      [resultAllies[0] ?? null, resultAllies[1] ?? null],
      resultSelectionSource ?? "direct_selection"
    );
    const allyKey = getAllyQueryKey(resultAllies);
    const key = `${allyKey}|${sortBy}`;
    if (lastViewedKeyRef.current === key) return;
    const previousKey = lastViewedKeyRef.current;
    const previousAllyKey = previousKey ? previousKey.split("|").slice(0, -1).join("|") : null;
    const source =
      previousAllyKey === allyKey
        ? "sort_change"
        : resultSelectionSource === "url_restore"
          ? "url_restore"
          : "filter_change";
    lastViewedKeyRef.current = key;
    explorationDepthRef.current += 1;
    funnelStateRef.current = {
      viewed: true,
      openedDetail: false,
      ally1Code: a1,
      ally2Code: a2,
      resultCount: recommendations.length,
      sortBy: sortBy as SynergySortBy,
      explorationDepth: explorationDepthRef.current,
    };
    analytics.synergyResultViewed({
      ...funnelContext,
      resultCount: recommendations.length,
      sortBy: sortBy as SynergySortBy,
      tier: useTrioSnapshot ? "DIAMOND+" : "",
      patch: useTrioSnapshot ? TRIO_BUCKET_PATCH : "",
    });
    analytics.synergyExplorationAdvanced({
      ally1Code: a1,
      ally2Code: a2,
      resultCount: recommendations.length,
      sortBy: sortBy as SynergySortBy,
      explorationDepth: explorationDepthRef.current,
      isWeaponScope: true,
      source,
    });
  }, [
    analyticsEnabled,
    showLoading,
    recommendations,
    resultAllies,
    resultCharCodes,
    resultSelectionSource,
    sortBy,
    useTrioSnapshot,
  ]);

  const emitFunnelExit = React.useCallback(() => {
    const state = funnelStateRef.current;
    if (!state.viewed) return;
    analytics.synergyFunnelExited({
      ally1Code: state.ally1Code,
      ally2Code: state.ally2Code,
      resultCount: state.resultCount,
      sortBy: state.sortBy,
      explorationDepth: state.explorationDepth,
      openedDetail: state.openedDetail,
      isWeaponScope: true,
    });
    state.viewed = false;
  }, []);

  React.useEffect(() => {
    const handlePageHide = () => emitFunnelExit();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") emitFunnelExit();
    };

    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      emitFunnelExit();
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [emitFunnelExit]);

  // synergy_recommendation_clicked — ref-stable 콜백 (ComboWeaponCard memo 보존)
  const recClickStateRef = React.useRef({
    analyticsEnabled,
    recommendationsLength: recommendations.length,
    resultAllies,
    selectionSource: resultSelectionSource,
    sortBy,
  });
  React.useEffect(() => {
    recClickStateRef.current = {
      analyticsEnabled,
      recommendationsLength: recommendations.length,
      resultAllies,
      selectionSource: resultSelectionSource,
      sortBy,
    };
  }, [analyticsEnabled, recommendations.length, resultAllies, resultSelectionSource, sortBy]);
  const onRecommendationClick = React.useCallback((pickedCode: number, pickedRank: number) => {
    const {
      analyticsEnabled: measurementEnabled,
      recommendationsLength,
      resultAllies: allies,
      selectionSource: currentSelectionSource,
      sortBy: currentSortBy,
    } = recClickStateRef.current;
    if (!measurementEnabled) return;
    funnelStateRef.current.openedDetail = true;
    analytics.synergyRecommendationClicked({
      ...buildSynergyFunnelContext(
        [allies[0] ?? null, allies[1] ?? null],
        currentSelectionSource ?? "direct_selection"
      ),
      resultCount: recommendationsLength,
      pickedCode,
      pickedRank,
      sortBy: currentSortBy as SynergySortBy,
    });
  }, []);

  const loadCoreVariants = React.useCallback(
    (group: GroupedCombo, signal?: AbortSignal) =>
      fetchCoreVariantRows(resultAllies, group, signal),
    [resultAllies]
  );

  // eslint-disable-next-line react-hooks/incompatible-library -- This component opts out of memoization to read the current virtual range.
  const rowVirtualizer = useVirtualizer({
    enabled: !renderPreview,
    count: visibleRecommendations.length,
    getScrollElement: () => resultsScrollRef.current,
    getItemKey: (index) => {
      const group = visibleRecommendations[index];
      return `${group.character1}-${group.weaponType1}-${group.character2}-${group.weaponType2}-${group.character3}-${group.weaponType3}`;
    },
    estimateSize: () => VIRTUAL_CARD_ESTIMATE,
    overscan: RESULT_CARD_OVERSCAN,
    scrollMargin: virtualScrollMargin,
  });

  React.useLayoutEffect(() => {
    if (visibleRecommendations.length === 0) return;
    const el = virtualListRef.current;
    if (!el) return;

    const updateScrollMargin = () => {
      setVirtualScrollMargin(el.offsetTop);
    };

    updateScrollMargin();
    const observer = new ResizeObserver(updateScrollMargin);
    if (el.previousElementSibling) observer.observe(el.previousElementSibling);
    return () => observer.disconnect();
  }, [visibleRecommendations.length, visibleResetKey]);

  React.useLayoutEffect(() => {
    if (renderPreview) return;
    rowVirtualizer.scrollToOffset(0);
  }, [renderPreview, rowVirtualizer, visibleResetKey]);

  // measureElement의 ref 콜백과 ResizeObserver가 실제 카드 높이를 갱신한다.
  // 여기서 measure()를 호출하면 펼친 카드의 캐시도 추정치로 초기화되어 다음 카드와 겹칠 수 있다.

  if (renderPreview) {
    return renderPreview({ groups: recommendations.slice(0, 3), loading: showLoading, error });
  }

  const title =
    resultCharCodes.length === 2
      ? t("titlePair", {
          ally1: getCharName(resultCharCodes[0]),
          ally2: getCharName(resultCharCodes[1]),
        })
      : resultCharCodes.length === 1
        ? t("titleSingle", { ally: getCharName(resultCharCodes[0]) })
        : undefined;
  const share = () => {
    const ally1Code = resultCharCodes[0] ?? null;
    const ally2Code = resultCharCodes[1] ?? null;
    const buildShareUrl = (method: "native" | "clipboard") => {
      const shareBase = new URL(window.location.href);
      shareBase.pathname = `/${locale}/synergy-detail`;
      return buildSynergyShareUrl(shareBase.toString(), resultCharCodes, method);
    };
    if (isMobileDevice() && typeof navigator.share === "function") {
      navigator
        .share({ title, url: buildShareUrl("native") })
        .then(() => {
          analytics.synergyShared({
            ally1Code,
            ally2Code,
            scope: "synergy_detail",
            method: "native",
          });
        })
        .catch(() => {});
      return;
    }
    navigator.clipboard.writeText(buildShareUrl("clipboard")).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      analytics.synergyShared({
        ally1Code,
        ally2Code,
        scope: "synergy_detail",
        method: "clipboard",
      });
    });
  };

  return (
    <>
      <CompositionResultsControls
        title={title ?? interactiveT("resultsTitle")}
        actions={title ? { onShare: share, onReset: clearAllies, copied } : undefined}
        focusCount={focusCharWeapons.length}
        focusPool={focusPool}
        minimumGames={minimumGames}
        onMinimumGamesChange={updateMinimumGames}
        sort={sortBy}
        onSortChange={updateSortBy}
        isDetail
      />

      <div className="composition-results-body flex flex-col gap-2">
        <div className="composition-results-content">
          <SectionErrorBoundary sectionName={t("sectionName")}>
            {resultAllies.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-14 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted-foreground)]">
                  <Users className="h-7 w-7" strokeWidth={2} />
                </div>
                <p className="text-[15px] font-semibold text-[var(--color-foreground)]/92">
                  {t("empty.prompt")}
                </p>
              </div>
            ) : showLoading ? (
              <CompositionResultsSkeleton />
            ) : error ? (
              <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] py-16">
                <p className="text-sm text-[var(--color-danger)]">{error}</p>
              </div>
            ) : recommendations.length > 0 ? (
              <div
                data-sr-block
                data-result-version={resultVersion}
                className="composition-results-list synergy-results-compact flex flex-col gap-1.5"
              >
                <div
                  ref={resultsScrollRef}
                  className="composition-comparison-scroll"
                  data-sort-by={sortBy}
                  tabIndex={0}
                  role="region"
                  aria-label={t("sectionName")}
                >
                  <div className="composition-comparison-heading">
                    <span className="composition-comparison-heading__identity">
                      {t("sectionName")}
                    </span>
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
                        onClick={() => updateSortBy(value)}
                        aria-label={t("sortMetricAria", { metric: metricT(label) })}
                        aria-pressed={sortBy === value}
                        data-active={sortBy === value || undefined}
                        data-sort-metric={value}
                      >
                        {metricT(label)}
                        {sortBy === value ? (value === "averageRank" ? " ↑" : " ↓") : ""}
                      </button>
                    ))}
                    <span aria-hidden="true" />
                  </div>
                  <div
                    ref={virtualListRef}
                    className="composition-comparison-list relative"
                    style={{ height: rowVirtualizer.getTotalSize() }}
                  >
                    {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                      const group = visibleRecommendations[virtualRow.index];
                      return (
                        <div
                          key={virtualRow.key}
                          data-index={virtualRow.index}
                          ref={rowVirtualizer.measureElement}
                          className="absolute left-0 top-0 w-full pb-2"
                          style={{
                            transform: `translateY(${virtualRow.start - virtualScrollMargin}px)`,
                          }}
                        >
                          {virtualRow.index === 0 && matchesFocusPool(group) && (
                            <div className="composition-results-group-label">
                              {t("focusGroupLabel")}
                            </div>
                          )}
                          <ComboWeaponCard
                            key={`${group.character1}-${group.weaponType1}-${group.character2}-${group.weaponType2}-${group.character3}-${group.weaponType3}`}
                            group={group}
                            rank={virtualRow.index + 1}
                            getCharName={getCharName}
                            getWeaponName={getWeaponName}
                            getTraitName={getTraitName}
                            selectedCharCodes={resultCharCodes}
                            isFocusPoolCombo={matchesFocusPool(group)}
                            loadTraitVariants={loadCoreVariants}
                            onRecommendationClick={onRecommendationClick}
                            affinityEvidence={
                              ENABLE_COMPOSITION_ANALYSIS
                                ? affinityEvidenceByKey[
                                    buildCompositionAffinityKey(getGroupAffinityMembers(group))
                                  ]
                                : undefined
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
                {hasMoreRecommendations ? (
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleCount((current) =>
                        Math.min(current + VISIBLE_RESULTS_STEP, recommendations.length)
                      )
                    }
                    className="dashboard-tab mx-auto mt-3 min-h-[38px] px-4 text-sm font-semibold"
                  >
                    {t("more", {
                      visible: Math.min(visibleCount, recommendations.length),
                      total: recommendations.length,
                    })}
                  </button>
                ) : null}
              </div>
            ) : focusOnly && focusPool ? (
              <FocusPoolEmptyResults filter={focusPool} />
            ) : (
              <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-14 text-center">
                <Users
                  className="mb-3 h-10 w-10 text-[var(--color-foreground)]/35"
                  strokeWidth={1.75}
                />
                <p className="text-[14px] font-medium text-[var(--color-foreground)]">
                  {minimumGames > 0
                    ? t("emptyMinimumGames", { count: minimumGames })
                    : t("emptyNoData")}
                </p>
                <button
                  onClick={() => {
                    if (minimumGames > 0) updateMinimumGames(0);
                    else clearAllies();
                  }}
                  className="mt-3 text-[12px] font-semibold text-[var(--color-primary-hover)] hover:underline active:opacity-70 min-h-[44px] px-2"
                >
                  {minimumGames > 0 ? t("showAllSamples") : t("clearAllies")}
                </button>
              </div>
            )}
          </SectionErrorBoundary>
        </div>
        {resultAllies.length > 0 ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">
            {t("trioDetailDataNotice")}
          </p>
        ) : null}
      </div>
    </>
  );
}
