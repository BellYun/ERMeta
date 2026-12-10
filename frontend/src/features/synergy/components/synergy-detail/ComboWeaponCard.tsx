"use client";

import { ChevronRight } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import bestTraits121 from "@/data/character-best-traits-12-1.json";
import type { CompositionAffinityEvidence } from "@/features/character/lib/characterAffinityComposition";
import { getCharacterMiniWebpUrl } from "@/features/character/lib/characterMap";
import {
  assignComboTier,
  COMBO_TIER_WEIGHTS,
  PERFORMANCE_TIER_MIN_GAMES,
} from "@/features/character/lib/tierScoring";
import { getWeaponGroupImageUrl } from "@/features/character/lib/weaponMap";
import { TierBadge } from "@/features/rankings/components/TierBadge";
import {
  buildTrioCompositionInsight,
  getCachedTrioCompositionInsight,
  getCompositionInsightCacheKey,
  type TrioCompositionInsight,
} from "@/features/synergy/lib/synergyComposition";
import { groupTrioCoreVariants } from "@/features/synergy/lib/trioWeaponGrouping";
import { Link } from "@/i18n/navigation";
import { analytics, type CandidateAnalysisMode } from "@/shared/lib/analytics";
import { cn } from "@/shared/lib/utils";
import { WeaponIcon } from "@/shared/ui/WeaponIcon";
import { CompositionAnalysisPanel } from "./CompositionAnalysisPanel";
import {
  scheduleCompositionAnalysisIdle,
  takeCompletedSpeculation,
  type CompositionAnalysisMembers,
} from "./speculativeCompositionAnalysis";
import { TraitIcon } from "./TraitIcon";
import {
  RankDistributionBar,
  TrioDetailCollectingNotice,
  TrioPowerCurveChart,
} from "./TrioPerformanceCharts";
import chartStyles from "./TrioPerformanceCharts.module.css";
import type { TrioWeaponResult } from "./types";
import { useTapGuard } from "./useTapGuard";

const CANDIDATE_ANALYSIS_MEASURE = "ermeta-synergy-candidate-click-to-analysis-ready";
export const ENABLE_COMPOSITION_ANALYSIS = false;
const characterBestTraits: Partial<Record<string, number>> = bestTraits121;
let analysisInteractionSequence = 0;

function useDeferredCompositionInsight(
  group: GroupedCombo,
  affinityEvidence: CompositionAffinityEvidence | undefined,
  active: boolean
) {
  const members = React.useMemo(
    () => (active ? getGroupCompositionAnalysisMembers(group) : null),
    [active, group]
  );
  const insightKey = members ? getCompositionInsightCacheKey(members, affinityEvidence) : null;
  const suppliedInsight = members && !affinityEvidence ? group.compositionInsight : null;
  const cachedInsight = members && getCachedTrioCompositionInsight(members, affinityEvidence);
  const [computed, setComputed] = React.useState<{
    key: string;
    insight: TrioCompositionInsight;
  } | null>(null);

  React.useEffect(() => {
    if (!members || insightKey === null || suppliedInsight || cachedInsight) return;

    let cancelled = false;
    const cancelIdle = scheduleCompositionAnalysisIdle(() => {
      const insight = buildTrioCompositionInsight(members, affinityEvidence);
      if (cancelled) return;
      React.startTransition(() => setComputed({ key: insightKey, insight }));
    });

    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [affinityEvidence, cachedInsight, insightKey, members, suppliedInsight]);

  if (suppliedInsight) return suppliedInsight;
  if (cachedInsight) return cachedInsight;
  return computed?.key === insightKey ? computed.insight : null;
}

/** Level 1 (접힘): 실험체+무기 조합 (mainCore 집계) */
export interface GroupedCombo {
  character1: number;
  weaponType1: number;
  character2: number;
  weaponType2: number;
  character3: number;
  weaponType3: number;
  totalGames: number;
  winRate: number;
  averageRP: number;
  averageRank: number;
  rankCounts?: number[] | null;
  dayKills?: number[] | null;
  compositionInsight?: TrioCompositionInsight | null;
  /** Level 2 (펼침): 특성별 브레이크다운 */
  traitVariants: TrioWeaponResult[];
}

export function getGroupCompositionAnalysisMembers(
  group: GroupedCombo
): CompositionAnalysisMembers {
  return [
    { character: group.character1, weapon: group.weaponType1 },
    { character: group.character2, weapon: group.weaponType2 },
    { character: group.character3, weapon: group.weaponType3 },
  ];
}

interface OrderedMember {
  char: number;
  weapon: number;
}

function getOrderedMembers(group: GroupedCombo, selectedCharCodes: number[]): OrderedMember[] {
  const members: OrderedMember[] = [
    { char: group.character1, weapon: group.weaponType1 },
    { char: group.character2, weapon: group.weaponType2 },
    { char: group.character3, weapon: group.weaponType3 },
  ];
  const allies: OrderedMember[] = [];
  const rest: OrderedMember[] = [];
  for (const m of members) {
    if (selectedCharCodes.includes(m.char) && allies.length < selectedCharCodes.length) {
      allies.push(m);
    } else {
      rest.push(m);
    }
  }
  allies.sort((a, b) => selectedCharCodes.indexOf(a.char) - selectedCharCodes.indexOf(b.char));
  return [...allies, ...rest];
}

function getCoreForMember(m: OrderedMember, v: TrioWeaponResult): number | null {
  if (m.char === v.character1) return v.mainCore1;
  if (m.char === v.character2) return v.mainCore2;
  return v.mainCore3;
}

function getWeaponForMember(m: OrderedMember, v: TrioWeaponResult): number {
  if (m.char === v.character1) return v.weaponType1;
  if (m.char === v.character2) return v.weaponType2;
  return v.weaponType3;
}

function hasCoreData(v: TrioWeaponResult): boolean {
  return Boolean(
    (v.mainCore1 && v.mainCore1 > 0) ||
    (v.mainCore2 && v.mainCore2 > 0) ||
    (v.mainCore3 && v.mainCore3 > 0)
  );
}

interface ComboWeaponCardProps {
  group: GroupedCombo;
  rank: number;
  getCharName: (code: number) => string;
  getWeaponName: (code: number) => string;
  getTraitName: (code: number) => string | null;
  selectedCharCodes: number[];
  prefetchCharacterLinks?: boolean;
  isFocusPoolCombo?: boolean;
  loadTraitVariants?: (group: GroupedCombo, signal?: AbortSignal) => Promise<TrioWeaponResult[]>;
  /** 추천(gold ring) 실험체 Link 클릭 시 호출. 부모가 analytics 발화. 메모이제이션 유지를 위해 ref-stable하게 전달할 것. */
  onRecommendationClick?: (pickedCode: number, pickedRank: number) => void;
  affinityEvidence?: CompositionAffinityEvidence;
}

/**
 * 30개 이상의 카드가 렌더되므로 React.memo 필수.
 * selectedCharCodes는 SynergyDetailResults에서 useMemo로 identity를 안정화하여 전달.
 * 상위 re-render(필터/정렬) 시 group/rank/selectedCharCodes가 변하지 않은 카드는 skip.
 */
function ComboWeaponCardImpl({
  group,
  rank,
  getCharName,
  getWeaponName,
  getTraitName,
  selectedCharCodes,
  prefetchCharacterLinks,
  isFocusPoolCombo = false,
  loadTraitVariants,
  onRecommendationClick,
  affinityEvidence,
}: ComboWeaponCardProps) {
  const resultLocale = useLocale();
  const resultLabels = (
    {
      ko: ["아군", "추천", "분석"],
      en: ["Ally", "Candidate", "Details"],
      ja: ["味方", "候補", "詳細"],
      "zh-Hans": ["队友", "推荐", "分析"],
      "zh-Hant": ["隊友", "推薦", "分析"],
    } as Record<string, string[]>
  )[resultLocale] ?? ["Ally", "Candidate", "Details"];
  const t = useTranslations("synergyComboCard");
  const weaponSelectionT = useTranslations("weaponAllySelector");
  const [showTraits, setShowTraits] = React.useState(false);
  const compositionInsight = useDeferredCompositionInsight(
    group,
    affinityEvidence,
    ENABLE_COMPOSITION_ANALYSIS && showTraits
  );
  const [showAllVariants, setShowAllVariants] = React.useState(false);
  const [loadedTraitVariants, setLoadedTraitVariants] = React.useState<TrioWeaponResult[] | null>(
    null
  );
  const ordered = React.useMemo(
    () => getOrderedMembers(group, selectedCharCodes),
    [group, selectedCharCodes]
  );
  const isSmallSample = group.totalGames < PERFORMANCE_TIER_MIN_GAMES;
  const tier = isSmallSample
    ? null
    : assignComboTier({
        winRate: group.winRate,
        averageRank: group.averageRank,
        averageRP: group.averageRP,
      });
  const tierWeightDescription = `${t("rp")} ${COMBO_TIER_WEIGHTS.averageRP * 100}% · ${t("averageRank")} ${COMBO_TIER_WEIGHTS.survival * 100}% · ${t("winRate")} ${COMBO_TIER_WEIGHTS.winRate * 100}%`;
  const traitMembers = React.useMemo(() => {
    if (!showTraits || ordered.every(({ weapon }) => weapon > 0)) return ordered;

    // 무기 통합 카드는 표본이 가장 많은 원본 행의 무기로 대표 특성을 찾는다.
    const mostPlayed = group.traitVariants.reduce<TrioWeaponResult | undefined>(
      (best, row) => (!best || row.totalGames > best.totalGames ? row : best),
      undefined
    );
    return mostPlayed
      ? ordered.map((member) => ({
          ...member,
          weapon: member.weapon || getWeaponForMember(member, mostPlayed),
        }))
      : ordered;
  }, [group.traitVariants, ordered, showTraits]);
  const shouldLoadTraitVariants = Boolean(
    showTraits &&
    loadTraitVariants &&
    loadedTraitVariants === null &&
    !group.traitVariants.some(hasCoreData)
  );

  React.useEffect(() => {
    if (!loadTraitVariants || !shouldLoadTraitVariants) return;

    const controller = new AbortController();
    loadTraitVariants(group, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setLoadedTraitVariants(rows);
      })
      .catch((error: unknown) => {
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }
        setLoadedTraitVariants(group.traitVariants);
      });

    return () => controller.abort();
  }, [group, loadTraitVariants, shouldLoadTraitVariants]);

  const traitVariants = loadedTraitVariants ?? group.traitVariants;
  const SMALL_SAMPLE_VARIANT_GAMES = 3;
  // 4판 이상 주류 특성 조합을 우선 노출하고, 3판 이하 소표본은 "더보기"로 내림.
  const sortedVariants = React.useMemo(() => {
    if (!showTraits) return [];
    const grouped = groupTrioCoreVariants(traitVariants);
    const meaningful = grouped
      .filter((v) => v.totalGames > SMALL_SAMPLE_VARIANT_GAMES)
      .sort((a, b) => b.averageRP - a.averageRP);
    const smallSample = grouped
      .filter((v) => v.totalGames <= SMALL_SAMPLE_VARIANT_GAMES)
      .sort((a, b) => b.totalGames - a.totalGames || b.averageRP - a.averageRP);
    return [...meaningful, ...smallSample].slice(0, 10);
  }, [showTraits, traitVariants]);
  const INITIAL_VARIANTS = 3;
  const meaningfulVariantCount = sortedVariants.filter(
    (v) => v.totalGames > SMALL_SAMPLE_VARIANT_GAMES
  ).length;
  const initialVariantCount =
    meaningfulVariantCount > 0
      ? Math.min(INITIAL_VARIANTS, meaningfulVariantCount)
      : Math.min(1, sortedVariants.length);
  const visibleVariants = showAllVariants
    ? sortedVariants
    : sortedVariants.slice(0, initialVariantCount);
  const hasMoreVariants = sortedVariants.length > initialVariantCount;

  // pointer 단계로 토글해 onClick frame 까지 밀리는 커밋을 앞당김
  // (.omc/touch-delay-jscontention-2026-04-15.md — 실측 병목은 Safari dispatch 가 아닌 커밋 비용).
  // ChevronRight rotate 는 urgent 유지하되 패널 mount(10 variant × TraitIcon) 는 startTransition 으로 양보.
  const pendingAnalysisInteractionRef = React.useRef<{
    startMark: string;
    startedAt: number;
    mode: CandidateAnalysisMode;
  } | null>(null);

  const toggleTraits = () => {
    if (ENABLE_COMPOSITION_ANALYSIS && !showTraits) {
      const compositionMembers = getGroupCompositionAnalysisMembers(group);
      const cached = getCachedTrioCompositionInsight(compositionMembers, affinityEvidence);
      const speculativeMetadata = cached
        ? takeCompletedSpeculation(
            getCompositionInsightCacheKey(compositionMembers, affinityEvidence)
          )
        : null;
      const mode: CandidateAnalysisMode = speculativeMetadata
        ? "speculative_cache_hit"
        : cached
          ? "cache_hit"
          : "on_demand";
      const interactionId = ++analysisInteractionSequence;
      const startMark = `${CANDIDATE_ANALYSIS_MEASURE}-start-${interactionId}`;
      const startedAt = performance.now();
      performance.mark(startMark);
      pendingAnalysisInteractionRef.current = { startMark, startedAt, mode };

      if (speculativeMetadata) {
        analytics.speculativeAnalysisHit({
          candidateRank: rank,
          speculativeDurationMs: speculativeMetadata.durationMs,
          savedCalculationMs: speculativeMetadata.durationMs,
        });
      }
    } else if (ENABLE_COMPOSITION_ANALYSIS) {
      const pending = pendingAnalysisInteractionRef.current;
      if (pending) performance.clearMarks(pending.startMark);
      pendingAnalysisInteractionRef.current = null;
    }

    React.startTransition(() => {
      setShowTraits((prev) => !prev);
      setShowAllVariants(false); // 접을 때 내부 더보기 상태도 초기화
    });
  };

  React.useEffect(() => {
    if (!ENABLE_COMPOSITION_ANALYSIS) return;
    const pending = pendingAnalysisInteractionRef.current;
    if (!showTraits || !compositionInsight || !pending) return;

    const endMark = `${pending.startMark}-ready`;
    const durationMs = Math.max(0, performance.now() - pending.startedAt);
    performance.mark(endMark);
    performance.measure(CANDIDATE_ANALYSIS_MEASURE, pending.startMark, endMark);
    performance.measure(
      `${CANDIDATE_ANALYSIS_MEASURE}-${pending.mode}`,
      pending.startMark,
      endMark
    );
    performance.clearMarks(pending.startMark);
    performance.clearMarks(endMark);
    analytics.synergyCandidateAnalysisReady({
      candidateRank: rank,
      durationMs,
      mode: pending.mode,
    });
    pendingAnalysisInteractionRef.current = null;
  }, [compositionInsight, rank, showTraits]);

  // 스크롤 가드 (.omc/touch-delay-jscontention-2026-04-15.md): onPointerUp 은 onClick 과 달리
  // 스크롤 발생 시 브라우저가 차단해주지 않으므로 pointermove 단계에서 SLOP=10px 누적 가드.
  const tapGuard = useTapGuard(toggleTraits);

  // 부모 가상 스크롤이 이 카드의 실제 높이를 ResizeObserver로 측정한다.
  // content-visibility/contain-intrinsic-size를 함께 쓰면 비동기 펼침 높이가 누락되어 카드가 겹칠 수 있다.
  return (
    <div
      data-focus-pool={isFocusPoolCombo || undefined}
      className={cn(
        "composition-result-card rounded-md border bg-[var(--color-surface)] transition-colors duration-150 hover:bg-[var(--color-surface-2)] motion-reduce:transition-none",
        isFocusPoolCombo
          ? "border-[color-mix(in_srgb,var(--color-accent)_46%,var(--color-border-light))] bg-[color-mix(in_srgb,var(--color-accent-muted)_62%,var(--color-surface))] shadow-[inset_3px_0_0_color-mix(in_srgb,var(--color-accent)_72%,transparent)]"
          : rank <= 3
            ? "border-[var(--color-border-light)]"
            : "border-[var(--color-border)]"
      )}
    >
      {/* 메인 행 — 포인터 단계로 특성 토글 (div+role로 Link 중첩 이슈 해소) */}
      <div
        role="button"
        tabIndex={0}
        {...tapGuard}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleTraits();
          }
        }}
        style={{ touchAction: "manipulation" }}
        aria-expanded={showTraits}
        className="composition-result-card__summary w-full flex items-center gap-1 sm:gap-1.5 px-2 py-1.5 sm:py-2 text-left cursor-pointer rounded-md transition-colors duration-150 hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-2)] motion-reduce:transition-none"
      >
        {/* 순위 */}
        <span
          className={cn(
            "composition-result-card__rank w-4 sm:w-5 shrink-0 text-center text-xs sm:text-sm font-bold",
            rank === 1
              ? "text-[var(--color-accent-gold)]"
              : rank === 2
                ? "text-[var(--color-foreground)]"
                : rank === 3
                  ? "text-[var(--color-muted-foreground)]"
                  : "text-[var(--color-foreground)]/55"
          )}
        >
          {rank}
        </span>

        {tier ? (
          <span
            className="composition-result-card__tier inline-flex shrink-0"
            aria-label={`Tier ${tier}: ${tierWeightDescription}`}
            title={tierWeightDescription}
          >
            <TierBadge
              tier={tier}
              className="h-5 min-w-7 px-1 text-[9px] sm:h-6 sm:min-w-8 sm:px-1.5"
            />
          </span>
        ) : isSmallSample ? (
          <span className="composition-result-card__tier inline-flex shrink-0">
            <span className="inline-flex h-5 min-w-7 items-center justify-center whitespace-nowrap rounded-md border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 px-1 text-[9px] font-bold text-[var(--color-warning)] sm:h-6 sm:min-w-8 sm:px-1.5">
              {t("smallSample")}
            </span>
          </span>
        ) : null}

        {/* 3실험체 + 무기 */}
        <div className="composition-result-card__members flex flex-col items-center gap-1">
          <div className="flex items-center gap-0.5 sm:gap-1">
            {ordered.map((m, i) => {
              const isRecommended = !selectedCharCodes.includes(m.char);
              const weaponIconUrl = getWeaponGroupImageUrl(m.weapon);
              return (
                <React.Fragment key={`${m.char}-${m.weapon}`}>
                  <Link
                    href={`/character/${m.char}${m.weapon > 0 ? `?weapon=${m.weapon}` : ""}`}
                    prefetch={prefetchCharacterLinks}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isRecommended) onRecommendationClick?.(m.char, rank);
                    }}
                    onTouchEnd={(e) => e.stopPropagation()}
                    // 외부 div[role=button]가 특성 토글을 처리하므로 링크의 포인터 이벤트를 분리한다.
                    onPointerDown={(e) => e.stopPropagation()}
                    onPointerUp={(e) => e.stopPropagation()}
                    aria-label={`${getCharName(m.char)} ${m.weapon > 0 ? getWeaponName(m.weapon) : weaponSelectionT("allWeapons")} 상세 보기`}
                    data-recommended={isRecommended || undefined}
                    className="group/member flex flex-col items-center gap-0.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  >
                    <span className="composition-result-card__member-label">
                      {resultLabels[isRecommended ? 1 : 0]}
                    </span>
                    <div
                      className={cn(
                        "relative h-7 w-7 sm:h-9 sm:w-9",
                        isRecommended
                          ? "text-[var(--color-accent-gold)]"
                          : "text-[var(--color-foreground)]"
                      )}
                    >
                      <span
                        className={cn(
                          "relative block h-full w-full overflow-hidden rounded-md bg-[var(--color-border)] transition-colors group-hover/member:outline group-hover/member:outline-1 group-hover/member:outline-[var(--color-accent)]",
                          isRecommended
                            ? "ring-2 ring-[var(--color-accent-gold)]"
                            : "ring-1 ring-[var(--color-border)]"
                        )}
                      >
                        <Image
                          src={getCharacterMiniWebpUrl(m.char)}
                          alt={getCharName(m.char)}
                          fill
                          className="object-cover"
                          sizes="(max-width: 640px) 28px, 36px"
                        />
                      </span>
                      {weaponIconUrl ? (
                        <span className="weapon-icon-backdrop absolute -bottom-1 -right-1 z-10 grid h-4 w-4 place-items-center rounded-full border shadow-sm sm:h-5 sm:w-5">
                          <WeaponIcon
                            src={weaponIconUrl}
                            size={16}
                            className="h-3.5 w-3.5 object-contain sm:h-4 sm:w-4"
                          />
                        </span>
                      ) : null}
                    </div>
                    <span
                      className={cn(
                        "w-10 sm:w-14 truncate text-center text-[9.5px] sm:text-[11.5px] font-bold ",
                        isRecommended
                          ? "text-[var(--color-accent-gold)]"
                          : "text-[var(--color-foreground)]/82"
                      )}
                    >
                      {getCharName(m.char)}
                    </span>
                  </Link>
                  {i < 2 && (
                    <span className="text-[8px] sm:text-[10px] text-[var(--color-border)] self-start mt-2 sm:mt-3">
                      +
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* 스탯 */}
        <div className="composition-result-card__metrics ml-auto flex items-center gap-1.5 sm:gap-4 text-right">
          <StatCol
            metric="win-rate"
            label={t("winRate")}
            value={`${group.winRate.toFixed(1)}%`}
            emphasized={group.winRate >= 12.5}
          />
          <StatCol
            label={t("rp")}
            value={`${group.averageRP > 0 ? "+" : ""}${group.averageRP.toFixed(1)}`}
            rp={group.averageRP}
          />
          <div className="composition-result-card__sample hidden sm:flex">
            <StatCol
              metric="totalGames"
              label={t("games")}
              value={group.totalGames.toLocaleString()}
            />
          </div>
          <div className="hidden sm:flex flex-col">
            <span className="text-[10px] font-medium text-[var(--color-foreground)]/55">
              {t("averageRank")}
            </span>
            <span
              data-stat="averageRank"
              data-metric-emphasis={group.averageRank <= 3.5 || undefined}
              className="text-sm font-bold text-[var(--color-foreground)]"
            >
              #{group.averageRank.toFixed(1)}
            </span>
          </div>

          <span className="composition-result-card__action">{resultLabels[2]}</span>
          <ChevronRight
            data-combo-toggle-hit-area
            className={cn(
              "h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-[var(--color-foreground)]/55",
              showTraits && "rotate-90 text-[var(--color-accent-foreground)]"
            )}
            strokeWidth={2.4}
          />
        </div>
      </div>

      {ENABLE_COMPOSITION_ANALYSIS && compositionInsight && showTraits ? (
        <CompositionAnalysisPanel
          compositionInsight={compositionInsight}
          affinityEvidence={affinityEvidence}
          ordered={ordered}
          getCharName={getCharName}
        />
      ) : null}

      {/* 특성 브레이크다운 */}
      {showTraits && (
        <div
          data-trait-breakdown
          className="px-2 py-2 flex flex-col gap-1.5 bg-[var(--color-surface-2)] border-t border-[var(--color-border)]"
        >
          {visibleVariants.map((v, vi) => (
            <div
              key={`${v.mainCore1}-${v.mainCore2}-${v.mainCore3}-${vi}`}
              className="composition-trait-row flex items-center gap-1.5 sm:gap-2 rounded-md bg-[var(--color-surface)] px-2 sm:px-3 py-1.5 sm:py-2 border border-[var(--color-border-light)]"
            >
              {/* 순위 열과 동일한 오프셋 */}
              <span className="composition-trait-row__offset w-1 sm:w-2 shrink-0" />
              {/* 특성 아이콘 — 실험체 열과 동일 gap/너비 */}
              <div className="composition-trait-row__traits flex items-center gap-0.5 sm:gap-1">
                {traitMembers.map((m, mi) => {
                  const core =
                    getCoreForMember(m, v) || characterBestTraits[`${m.char}_${m.weapon}`];
                  return (
                    <React.Fragment key={`${m.char}-trait-${vi}`}>
                      <div className="composition-trait-row__item flex flex-col items-center w-10 sm:w-14">
                        {core && core > 0 ? (
                          <TraitIcon code={core} name={getTraitName(core)} size="sm" />
                        ) : (
                          <span className="text-[8px] sm:text-[9px] text-[var(--color-muted-foreground)]">
                            -
                          </span>
                        )}
                      </div>
                      {mi < 2 && (
                        <span className="composition-trait-row__plus text-[8px] sm:text-[10px] text-[var(--color-border)] self-start mt-2 sm:mt-3">
                          +
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              {/* 스탯 */}
              <div className="composition-trait-row__metrics ml-auto flex items-center gap-2 sm:gap-5 text-right">
                <div className="composition-trait-row__metric-win">
                  <StatCol
                    metric="win-rate"
                    label={t("winRate")}
                    value={`${v.winRate.toFixed(1)}%`}
                    emphasized={v.winRate >= 12.5}
                    small
                  />
                </div>
                <div className="composition-trait-row__metric-rp">
                  <StatCol
                    label={t("rp")}
                    value={`${v.averageRP > 0 ? "+" : ""}${v.averageRP.toFixed(1)}`}
                    rp={v.averageRP}
                    small
                  />
                </div>
                <div className="composition-trait-row__metric-games hidden sm:flex">
                  <StatCol label={t("games")} value={v.totalGames.toLocaleString()} small />
                </div>
                <div className="composition-trait-row__metric-rank hidden">
                  <StatCol label={t("averageRank")} value={`#${v.averageRank.toFixed(1)}`} small />
                </div>
              </div>
            </div>
          ))}
          {hasMoreVariants && !showAllVariants && (
            <MoreButton
              label={t("moreTraits", { count: sortedVariants.length - initialVariantCount })}
              onActivate={() => React.startTransition(() => setShowAllVariants(true))}
            />
          )}
          {group.dayKills || group.rankCounts ? (
            <div className={chartStyles.charts}>
              {group.dayKills && (
                <TrioPowerCurveChart
                  dayKills={group.dayKills}
                  detailGames={group.rankCounts?.reduce((sum, count) => sum + count, 0)}
                />
              )}
              {group.rankCounts && <RankDistributionBar rankCounts={group.rankCounts} />}
            </div>
          ) : (
            <TrioDetailCollectingNotice />
          )}
        </div>
      )}
    </div>
  );
}

export const ComboWeaponCard = React.memo(ComboWeaponCardImpl, (prev, next) => {
  if (prev.rank !== next.rank) return false;
  if (prev.group !== next.group) return false;
  if (prev.getCharName !== next.getCharName) return false;
  if (prev.getWeaponName !== next.getWeaponName) return false;
  if (prev.getTraitName !== next.getTraitName) return false;
  if (prev.prefetchCharacterLinks !== next.prefetchCharacterLinks) return false;
  if (prev.isFocusPoolCombo !== next.isFocusPoolCombo) return false;
  if (prev.loadTraitVariants !== next.loadTraitVariants) return false;
  if (prev.affinityEvidence !== next.affinityEvidence) return false;
  // selectedCharCodes는 number[]이므로 shallow 비교
  const a = prev.selectedCharCodes;
  const b = next.selectedCharCodes;
  if (a !== b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  }

  return true;
});

function MoreButton({ label, onActivate }: { label: string; onActivate: () => void }) {
  const tapGuard = useTapGuard(
    React.useCallback(
      (e: React.PointerEvent) => {
        e.stopPropagation();
        onActivate();
      },
      [onActivate]
    )
  );
  return (
    <button
      type="button"
      {...tapGuard}
      onClick={(e) => e.stopPropagation()}
      className="mt-1 inline-flex items-center justify-center gap-1 self-center rounded px-2 py-1 text-[11px] font-normal text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)] active:text-[var(--color-foreground)] sm:text-xs"
      style={{ touchAction: "manipulation" }}
    >
      {label}
    </button>
  );
}

function StatCol({
  label,
  value,
  highlight,
  emphasized = false,
  metric,
  rp,
  small,
}: {
  label: string;
  value: string;
  color?: string;
  highlight?: "gold" | "muted";
  emphasized?: boolean;
  metric?: "win-rate" | "totalGames";
  rp?: number;
  small?: boolean;
}) {
  const textColor =
    highlight === "gold"
      ? "text-[var(--color-accent-gold)]"
      : highlight === "muted"
        ? "text-[var(--color-foreground)]/55"
        : emphasized
          ? "text-[var(--color-stat-up)]"
          : "text-[var(--color-foreground)]";

  return (
    <div className="flex flex-col">
      <span
        className={cn(
          "font-medium text-[var(--color-foreground)]/55",
          small ? "text-[8.5px] sm:text-[9.5px]" : "text-[8.5px] sm:text-[10px]"
        )}
      >
        {label}
      </span>
      <span
        data-stat={rp !== undefined ? "rp" : metric}
        data-rp={
          rp !== undefined ? (rp > 0 ? "positive" : rp < 0 ? "negative" : "neutral") : undefined
        }
        data-metric-emphasis={emphasized || undefined}
        className={cn(
          "font-bold",
          rp === undefined
            ? textColor
            : [
                "tabular-nums",
                rp > 0
                  ? "text-[var(--color-stat-up)]"
                  : rp < 0
                    ? "text-[var(--color-danger)]"
                    : "text-[var(--color-muted-foreground)]",
              ],
          small ? "text-[10.5px] sm:text-[12.5px]" : "text-[12px] sm:text-[14.5px]"
        )}
      >
        {value}
      </span>
    </div>
  );
}
