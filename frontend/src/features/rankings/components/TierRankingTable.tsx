"use client";

import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { getCharacterPatchNote } from "@/data/patch-notes";
import type { CharacterRole } from "@/features/character/lib/characterMap";
import {
  resolveCharacterName,
  buildFallbackMap,
  getVersionedCharacterMiniWebpUrl,
  getComboRoles,
} from "@/features/character/lib/characterMap";
import { resolveWeaponName } from "@/features/character/lib/weaponMap";
import { findRisingEvidence, shortEvidenceText } from "@/features/home/lib/risingEvidence";
import { findRisingWinRate, risingKey } from "@/features/home/lib/risingWinRate";
import type { CharacterRankingData, RankingResponse } from "@/features/rankings/lib/ranking";
import { getFixedEntryCost, hasComparableRP } from "@/features/synergy/lib/rpMetric";
import { getWeaponIconSpritePosition } from "@/generated/weaponIconSprite";
import { analytics, type TierGroupEnum } from "@/shared/lib/analytics";
import { withCurrentSeoLocale } from "@/shared/lib/localizedPath";
import { cn } from "@/shared/lib/utils";
import { useL10n } from "@/shared/providers/L10nProvider";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { WeaponIconSprite } from "@/shared/ui/WeaponIconSprite";
import { DeltaIndicator } from "./DeltaIndicator";
import { PatchNoteTooltip } from "./PatchNoteTooltip";
import { TierBadge } from "./TierBadge";
import { type DisplayRow, type PrevStats } from "./types";
import {
  assignTier,
  computeMetaRankPositions,
  computeMetaScores,
  getMetaRankingKey,
  sortRankingsByMetaScore,
} from "./utils";

function getPatchChangeBadge(patchNote: NonNullable<DisplayRow["patchNote"]>) {
  const types = patchNote.changes.map((change) => change.changeType);

  if (types.length > 0 && types.every((type) => type === "buff")) {
    return {
      label: "버프",
      kind: "buff",
      symbol: "▲",
      icon: TrendingUp,
      className:
        "border-transparent bg-[var(--color-stat-up)]/10 text-[var(--color-stat-up)] hover:bg-[var(--color-stat-up)]/15",
    };
  }

  if (types.length > 0 && types.every((type) => type === "nerf")) {
    return {
      label: "너프",
      kind: "nerf",
      symbol: "▼",
      icon: TrendingDown,
      className:
        "border-transparent bg-[var(--color-stat-down)]/10 text-[var(--color-stat-down)] hover:bg-[var(--color-stat-down)]/15",
    };
  }

  return {
    label: "조정",
    kind: "mixed",
    symbol: "◆",
    icon: RefreshCw,
    className:
      "border-transparent bg-[var(--studio-raised)] text-[var(--studio-secondary)] hover:bg-[var(--studio-rule)]",
  };
}

function RisingReason({ evidence }: { evidence: NonNullable<DisplayRow["risingEvidence"]> }) {
  const tRising = useTranslations("patchHome.rising");
  const detail = shortEvidenceText(evidence);
  const label = tRising(`evidence.${evidence.kind}`);
  const extraIndirect = evidence.kind === "direct" ? evidence.indirect : [];
  const full =
    evidence.kind === "direct"
      ? [
          [evidence.target, evidence.value].filter(Boolean).join(" · "),
          extraIndirect.length > 0
            ? tRising("indirectList", { items: extraIndirect.join(", ") })
            : null,
        ]
          .filter(Boolean)
          .join("\n")
      : evidence.kind === "indirect"
        ? tRising("indirectBody", { items: evidence.names.join(", ") })
        : tRising("noneBody");
  return (
    <span className="tier-ranking-rise-reason" data-kind={evidence.kind} title={full}>
      <span className="tier-ranking-rise-reason__tag">{label}</span>
      {detail ? <span className="tier-ranking-rise-reason__text">{detail}</span> : null}
      {extraIndirect.length > 0 ? (
        <span className="tier-ranking-rise-reason__more">
          {tRising("indirectMore", { count: extraIndirect.length })}
        </span>
      ) : null}
    </span>
  );
}

function RankChangeIndicator({ change }: { change: DisplayRow["rankChange"] }) {
  const t = useTranslations("tierRanking.rankChange");

  if (change === null) return null;

  const isNew = change === "new";
  const isUp = typeof change === "number" && change > 0;
  const isDown = typeof change === "number" && change < 0;
  const label = isNew
    ? t("new")
    : isUp
      ? t("up", { count: change })
      : isDown
        ? t("down", { count: Math.abs(change) })
        : t("unchanged");
  const value = isNew ? "NEW" : isUp ? `▲${change}` : isDown ? `▼${Math.abs(change)}` : "–";

  return (
    <span
      title={label}
      className={cn(
        "text-[9px] font-semibold leading-none tabular-nums",
        isUp
          ? "text-[var(--color-stat-up)]"
          : isDown
            ? "text-[var(--color-stat-down)]"
            : isNew
              ? "text-[var(--color-accent-foreground)]"
              : "text-[var(--studio-muted)]"
      )}
    >
      <span aria-hidden="true">{value}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

const fallbackMap = buildFallbackMap();
const ALL_ROLE = "all" as const;
type RoleTabValue = typeof ALL_ROLE | CharacterRole;

type SortKey = "rank" | "pickRate" | "winRate" | "averageRP";
type SortDir = "asc" | "desc";

function buildDisplayRows(
  rankings: CharacterRankingData[],
  previousRankings: CharacterRankingData[],
  currentPatch: string,
  previousPatch: string | null,
  l10n: Map<string, string>
): DisplayRow[] {
  const prevMap = new Map<number, PrevStats>();
  if (previousRankings.length > 0) {
    for (const r of previousRankings) {
      prevMap.set(getMetaRankingKey(r), {
        pickRate: r.pickRate,
        winRate: r.winRate,
        averageRP: hasComparableRP(currentPatch, previousPatch) ? r.averageRP : undefined,
      });
    }
  }

  const scores = computeMetaScores(rankings);
  const sorted = sortRankingsByMetaScore(rankings, scores);
  const previousRankPositions = computeMetaRankPositions(previousRankings);
  const hasPreviousRankings = previousRankings.length > 0;
  const risingKeys = new Set(findRisingWinRate(rankings, previousRankings).map(risingKey));

  return sorted.map((r, i) => {
    const rank = i + 1;
    const rankingKey = getMetaRankingKey(r);
    const previousRank = previousRankPositions.get(rankingKey);

    return {
      rank,
      rankChange: !hasPreviousRankings
        ? null
        : previousRank === undefined
          ? "new"
          : previousRank - rank,
      code: r.characterNum,
      roles: getComboRoles(r.characterNum, r.bestWeapon),
      weaponCode: r.bestWeapon,
      hasWeaponIcon: getWeaponIconSpritePosition(r.bestWeapon) !== null,
      name: resolveCharacterName(r.characterNum, l10n, fallbackMap),
      weaponName: resolveWeaponName(r.bestWeapon, l10n),
      imageUrl: getVersionedCharacterMiniWebpUrl(r.characterNum),
      tier: assignTier(scores.get(rankingKey) ?? 0),
      pickRate: r.pickRate,
      winRate: r.winRate,
      averageRP: r.averageRP,
      prev: prevMap.get(rankingKey) ?? null,
      patchNote: getCharacterPatchNote(r.characterNum, currentPatch) ?? null,
      rising: risingKeys.has(risingKey(r)),
      risingEvidence: risingKeys.has(risingKey(r))
        ? findRisingEvidence(r, currentPatch, l10n)
        : undefined,
    };
  });
}

interface TierRankingTableProps {
  initialData?: RankingResponse;
}

export function TierRankingTable({ initialData }: TierRankingTableProps) {
  const t = useTranslations("tierRanking");
  const tRising = useTranslations("patchHome.rising");
  const locale = useLocale();
  const [activeRole, setActiveRole] = React.useState<RoleTabValue>(ALL_ROLE);
  const rankingData = initialData ?? null;
  const patch = rankingData?.patchVersion ?? "";
  const matchmakingTier = rankingData?.tier ?? "";
  const entryCost = getFixedEntryCost(patch, matchmakingTier);
  const isLoading = !initialData;
  const [activeKey, setActiveKey] = React.useState<string | null>(null);
  const [sortKey, setSortKey] = React.useState<SortKey>("rank");
  const [sortDir, setSortDir] = React.useState<SortDir>("asc");
  const [showAll, setShowAll] = React.useState(false);
  const DEFAULT_VISIBLE = 20;
  const { l10n } = useL10n();
  const pathname = usePathname();
  const router = useRouter();
  const roleTabs = React.useMemo(
    () => [
      { value: ALL_ROLE, label: t("roles.all") },
      { value: "탱커" as const, label: t("roles.tank") },
      { value: "전사" as const, label: t("roles.fighter") },
      { value: "암살자" as const, label: t("roles.assassin") },
      { value: "스킬딜러" as const, label: t("roles.skillAmp") },
      { value: "원거리 딜러" as const, label: t("roles.ranged") },
      { value: "지원가" as const, label: t("roles.support") },
    ],
    [t]
  );

  const rows = React.useMemo(() => {
    if (!rankingData) return [];
    return buildDisplayRows(
      rankingData.rankings,
      rankingData.previousRankings,
      rankingData.patchVersion ?? patch ?? "",
      rankingData.previousPatch,
      l10n
    );
  }, [rankingData, l10n, patch]);

  const previousRoleRankPositions = React.useMemo(() => {
    if (!rankingData || activeRole === ALL_ROLE) return null;

    const role = activeRole;
    return computeMetaRankPositions(rankingData.previousRankings, (ranking) =>
      getComboRoles(ranking.characterNum, ranking.bestWeapon).includes(role)
    );
  }, [activeRole, rankingData]);

  const filtered = React.useMemo(() => {
    const roleRankedRows =
      activeRole === ALL_ROLE
        ? rows
        : rows
            .filter((row) => row.roles.includes(activeRole))
            .map((row, index) => {
              const rank = index + 1;
              const previousRank = previousRoleRankPositions?.get(
                getMetaRankingKey({ characterNum: row.code, bestWeapon: row.weaponCode })
              );

              return {
                ...row,
                rank,
                rankChange:
                  rankingData?.previousRankings.length === 0
                    ? null
                    : previousRank === undefined
                      ? "new"
                      : previousRank - rank,
              } satisfies DisplayRow;
            });

    if (sortKey === "rank") {
      return sortDir === "asc" ? roleRankedRows : [...roleRankedRows].reverse();
    }

    return [...roleRankedRows].sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      return sortDir === "asc" ? va - vb : vb - va;
    });
  }, [activeRole, previousRoleRankPositions, rankingData, rows, sortDir, sortKey]);

  const briefing = React.useMemo(() => {
    const roleRows =
      activeRole === ALL_ROLE ? rows : rows.filter((row) => row.roles.includes(activeRole));
    return roleRows.slice(0, 3);
  }, [activeRole, rows]);

  const visible = showAll ? filtered : filtered.slice(0, DEFAULT_VISIBLE);
  const hasMore = filtered.length > DEFAULT_VISIBLE;
  React.useEffect(() => {
    setActiveKey(null);
  }, [patch, matchmakingTier, activeRole, sortKey, sortDir, showAll]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "rank" ? "asc" : "desc");
    }
  };

  const navigateToCharacter = (char: DisplayRow) => {
    analytics.rankingCharacterClicked({
      characterCode: char.code,
      characterName: char.name,
      rank: char.rank,
      tier: char.tier ?? "",
      patch: patch ?? "",
      matchmakingTier: matchmakingTier as TierGroupEnum,
    });
    router.push(
      withCurrentSeoLocale(pathname, `/character/${char.code}?weapon=${char.weaponCode}`)
    );
  };

  const togglePatchNote = (e: React.MouseEvent<HTMLButtonElement>, key: string) => {
    e.stopPropagation();
    setActiveKey((current) => (current === key ? null : key));
  };

  return (
    <div className="flex flex-col gap-2">
      {/* ── Role Filter & Slim Guide Caption ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 min-w-0">
        <Tabs
          value={activeRole}
          onValueChange={(value) => {
            const nextRole = value as RoleTabValue;
            setActiveRole(nextRole);
            analytics.rankingTierTabChanged(nextRole);
          }}
          className="w-full sm:w-auto"
        >
          <TabsList
            aria-label={t("columns.character")}
            className="tier-role-tabs flex !h-auto !flex-wrap gap-1 w-full sm:w-auto"
          >
            {roleTabs.map(({ value, label }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="min-h-8 h-8 px-2.5 py-1 select-none"
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="text-[11px] text-[var(--studio-muted)] font-sans flex items-center gap-1.5 flex-wrap sm:justify-end">
          <span>
            {locale === "ko"
              ? "전 패치 대비 · 동일 티어·무기"
              : locale === "ja"
                ? "前パッチ比 · 同ランク帯・武器"
                : "Vs. prev patch · Same rank tier & weapon"}
          </span>
          {entryCost > 0 ? (
            <span
              className="inline-flex items-center gap-0.5 cursor-help"
              title={
                locale === "ko"
                  ? `평균 RP는 경기 중 획득 점수에서 선택한 분석 티어의 고정 입장료 ${entryCost}점을 뺀 값입니다.`
                  : locale === "ja"
                    ? `平均RPは試合中の獲得RPから選択ランク帯の固定入場料${entryCost}を差し引いた値です。`
                    : locale === "zh-Hans"
                      ? `平均 RP 为比赛内获得的 RP 减去所选段位的固定入场费 ${entryCost}。`
                      : locale === "zh-Hant"
                        ? `平均 RP 為對局中獲得的 RP 減去所選牌位的固定入場費 ${entryCost}。`
                        : `Average RP is in-match earned RP minus this analysis tier's fixed ${entryCost} entry cost.`
              }
            >
              · 평균 RP(입장료 {entryCost}점 차감)
              <CircleHelp
                className="h-3 w-3 inline text-[var(--studio-muted)] opacity-75"
                aria-hidden="true"
              />
            </span>
          ) : null}
        </div>
      </div>

      {/* ── Briefing: conclusion first (design.md v2) ── */}
      {!isLoading && briefing.length > 0 ? (
        <section className="rk-briefing" aria-labelledby="rk-briefing-title">
          <div className="rk-briefing__head">
            <h2 id="rk-briefing-title">{t("briefing.title")}</h2>
            <span>{t("briefing.hint")}</span>
          </div>
          <ol className="rk-briefing__list">
            {briefing.map((char, index) => (
              <li key={`${char.code}-${char.weaponCode}`}>
                <button
                  type="button"
                  className="rk-briefing__card"
                  data-first={index === 0 ? "" : undefined}
                  onClick={() => navigateToCharacter(char)}
                >
                  <span className="rk-briefing__rank">{index + 1}</span>
                  <span className="rk-briefing__portrait">
                    <Image
                      src={char.imageUrl}
                      alt=""
                      fill
                      unoptimized
                      className="object-cover"
                      sizes="48px"
                    />
                  </span>
                  <span className="rk-briefing__who">
                    <strong>{char.name}</strong>
                    <span>{char.weaponName}</span>
                  </span>
                  <TierBadge tier={char.tier} />
                  <span className="rk-briefing__stat">
                    <span className="rk-briefing__value">
                      {char.averageRP >= 0 ? "+" : ""}
                      {char.averageRP.toFixed(1)}
                    </span>
                    <span className="rk-briefing__label">
                      {t("columns.averageRp")} · {t("columns.winRate")} {char.winRate.toFixed(1)}%
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* ── Table ── */}
      <div className="tier-ranking-surface shadow-sm">
        {/* Desktop Table */}
        <div className="hidden sm:block">
          <Table className="tier-ranking-table">
            <TableHeader>
              <TableRow className="border-b border-[var(--studio-rule)] bg-[var(--studio-surface)] hover:bg-[var(--studio-surface)]">
                <SortableHead
                  label="#"
                  sortKey="rank"
                  currentKey={sortKey}
                  dir={sortDir}
                  onSort={handleSort}
                  className="w-14 text-center text-[var(--studio-muted)] text-xs font-semibold"
                />
                <TableHead className="w-12 px-2 text-center text-[var(--studio-muted)] text-xs font-semibold">
                  {t("columns.tier")}
                </TableHead>
                <TableHead className="px-3 text-[var(--studio-muted)] text-xs font-semibold">
                  {t("columns.character")}
                </TableHead>
                <SortableHead
                  label={t("columns.pickRate")}
                  sortKey="pickRate"
                  currentKey={sortKey}
                  dir={sortDir}
                  onSort={handleSort}
                  className="w-28 text-right text-[var(--studio-muted)] text-xs font-semibold"
                  tooltip={t("tooltips.pickRate")}
                />
                <SortableHead
                  label={t("columns.winRate")}
                  sortKey="winRate"
                  currentKey={sortKey}
                  dir={sortDir}
                  onSort={handleSort}
                  className="w-28 text-right text-[var(--studio-muted)] text-xs font-semibold"
                  tooltip={t("tooltips.winRate")}
                />
                <SortableHead
                  label={t("columns.averageRp")}
                  sortKey="averageRP"
                  currentKey={sortKey}
                  dir={sortDir}
                  onSort={handleSort}
                  className="w-32 text-right text-[var(--studio-muted)] text-xs font-semibold"
                  tooltip={t("tooltips.averageRp")}
                />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading
                ? Array.from({ length: 10 }).map((_, i) => (
                    <TableRow key={i} className="border-b border-[var(--studio-rule)]/50">
                      <TableCell className="px-3 py-2.5 text-center">
                        <Skeleton className="h-4 w-5 mx-auto bg-[var(--studio-raised)]" />
                      </TableCell>
                      <TableCell className="px-2 py-2.5">
                        <Skeleton className="h-6 w-6 rounded bg-[var(--studio-raised)]" />
                      </TableCell>
                      <TableCell className="px-2 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <Skeleton className="h-8 w-8 rounded-md shrink-0 bg-[var(--studio-raised)]" />
                          <Skeleton className="h-4 w-24 bg-[var(--studio-raised)]" />
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-left">
                        <Skeleton className="h-4 w-12 bg-[var(--studio-raised)]" />
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-left">
                        <Skeleton className="h-4 w-12 bg-[var(--studio-raised)]" />
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-left">
                        <Skeleton className="h-4 w-14 bg-[var(--studio-raised)]" />
                      </TableCell>
                    </TableRow>
                  ))
                : visible.map((char) => {
                    const key = `${char.code}-${char.weaponCode}`;
                    return (
                      <TableRow
                        key={key}
                        className={cn(
                          "group cursor-pointer border-b border-[var(--studio-rule)] last:border-b-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-accent-foreground)]",
                          "hover:bg-[var(--studio-raised)]"
                        )}
                        role="link"
                        tabIndex={0}
                        onClick={() => {
                          navigateToCharacter(char);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            navigateToCharacter(char);
                          }
                        }}
                        onMouseEnter={() => {
                          if (char.patchNote) setActiveKey(key);
                        }}
                        onMouseLeave={() => {
                          if (char.patchNote) setActiveKey(null);
                        }}
                      >
                        {/* Rank */}
                        <TableCell className="px-3 py-2 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span
                              className={cn(
                                "text-sm font-bold leading-none tabular-nums",
                                char.rank <= 3
                                  ? "text-[var(--color-accent-foreground)]"
                                  : "text-[var(--studio-muted)]"
                              )}
                            >
                              {char.rank}
                            </span>
                            <RankChangeIndicator change={char.rankChange} />
                          </div>
                        </TableCell>
                        {/* Tier */}
                        <TableCell className="px-2 py-2 text-center">
                          <TierBadge tier={char.tier} />
                        </TableCell>
                        {/* Character */}
                        <TableCell className="px-3 py-2">
                          <div className="relative flex items-center gap-2.5">
                            <div className="relative h-[34px] w-[34px] shrink-0">
                              <span className="absolute inset-0 overflow-hidden rounded-[6px] border border-[var(--studio-rule)] bg-[var(--studio-raised)]">
                                <Image
                                  src={char.imageUrl}
                                  alt={char.name}
                                  fill
                                  unoptimized
                                  className="object-cover"
                                  sizes="34px"
                                />
                              </span>
                              {char.hasWeaponIcon ? (
                                <span className="weapon-icon-backdrop absolute -bottom-1 -right-1 z-10 grid h-4 w-4 place-items-center rounded-[3px] border shadow-sm">
                                  <WeaponIconSprite code={char.weaponCode} size={12} />
                                </span>
                              ) : null}
                            </div>
                            <div className="min-w-0">
                              <span className="flex items-center gap-1.5">
                                <span className="text-[13px] font-bold text-[var(--studio-ink)] group-hover:text-[var(--color-accent-foreground)] transition-colors truncate block">
                                  {char.name}
                                </span>
                                {char.patchNote &&
                                  (() => {
                                    const badge = getPatchChangeBadge(char.patchNote);
                                    const BadgeIcon = badge.icon;
                                    return (
                                      <button
                                        type="button"
                                        aria-label={`${t("patchNoteButton", {
                                          patch: char.patchNote.patch,
                                        })} · ${badge.label}`}
                                        onClick={(e) => togglePatchNote(e, key)}
                                        aria-expanded={activeKey === key}
                                        data-patch-change={badge.kind}
                                        className={cn(
                                          "tier-ranking-change relative inline-flex h-[18px] shrink-0 items-center gap-1 rounded-[4px] border px-1.5 text-[10px] font-bold leading-none transition-colors after:absolute after:-inset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent-foreground)]",
                                          badge.className
                                        )}
                                      >
                                        <BadgeIcon
                                          className="tier-ranking-change__icon h-2.5 w-2.5"
                                          strokeWidth={2.2}
                                          aria-hidden="true"
                                        />
                                        <span className="tier-ranking-change__sym hidden" aria-hidden="true">
                                          {badge.symbol}
                                        </span>
                                        {badge.label}
                                      </button>
                                    );
                                  })()}
                              </span>
                              {/* 떡상 근거는 무기명 옆에 붙여 행을 두 줄(48px)로 유지 */}
                              <span className="tier-ranking-sub flex min-w-0 items-center gap-2">
                                <span className="shrink-0 text-[11px] font-medium text-[var(--studio-muted)] truncate">
                                  {char.weaponName}
                                </span>
                                {char.risingEvidence ? (
                                  <RisingReason evidence={char.risingEvidence} />
                                ) : null}
                              </span>
                            </div>
                            {char.patchNote && activeKey === key && (
                              <PatchNoteTooltip patchNote={char.patchNote} />
                            )}
                          </div>
                        </TableCell>
                        {/* Pick Rate */}
                        <TableCell className="px-3 py-2 text-right">
                          <span className="tier-ranking-value">
                            <span className="text-xs font-bold tabular-nums text-[var(--studio-ink)]">
                              {char.pickRate.toFixed(1)}%
                            </span>
                            <DeltaIndicator
                              current={char.pickRate}
                              previous={char.prev?.pickRate}
                              suffix="%p"
                            />
                          </span>
                        </TableCell>
                        {/* Win Rate */}
                        <TableCell className="px-3 py-2 text-right">
                          <span className="tier-ranking-value">
                            <span className="text-xs font-bold tabular-nums text-[var(--studio-ink)]">
                              {char.rising ? (
                                <span className="tier-ranking-rise">{tRising("badge")}</span>
                              ) : null}
                              {char.winRate.toFixed(1)}%
                            </span>
                            <DeltaIndicator
                              current={char.winRate}
                              previous={char.prev?.winRate}
                              suffix="%p"
                            />
                          </span>
                        </TableCell>
                        {/* Average RP */}
                        <TableCell className="px-3 py-2 text-right">
                          <span className="tier-ranking-value">
                            <span className="text-xs font-bold tabular-nums text-[var(--studio-ink)]">
                              {char.averageRP >= 0 ? "+" : ""}
                              {char.averageRP.toFixed(1)}
                            </span>
                            <DeltaIndicator
                              current={char.averageRP}
                              previous={char.prev?.averageRP}
                              suffix=" RP"
                            />
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
              {!isLoading && visible.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="text-center text-sm text-[var(--studio-muted)] py-16"
                  >
                    {t("empty")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Mobile List */}
        <div className="sm:hidden">
          <div className="grid grid-cols-[30px_minmax(0,1fr)_56px_56px_64px] items-center gap-1.5 border-b border-[var(--studio-rule)] bg-[var(--studio-surface)] px-3 py-2 text-[11px] font-semibold text-[var(--studio-muted)]">
            <span className="text-center select-none">#</span>
            <span className="select-none">{t("columns.character")}</span>
            <button
              type="button"
              onClick={() => handleSort("winRate")}
              aria-pressed={sortKey === "winRate"}
              className={cn(
                "min-h-9 whitespace-nowrap text-right font-semibold transition-colors",
                sortKey === "winRate"
                  ? "text-[var(--color-accent-foreground)]"
                  : "text-[var(--studio-muted)] hover:text-[var(--studio-ink)]"
              )}
            >
              {t("columns.winRate")}
            </button>
            <button
              type="button"
              onClick={() => handleSort("pickRate")}
              aria-pressed={sortKey === "pickRate"}
              className={cn(
                "min-h-9 whitespace-nowrap text-right font-semibold transition-colors",
                sortKey === "pickRate"
                  ? "text-[var(--color-accent-foreground)]"
                  : "text-[var(--studio-muted)] hover:text-[var(--studio-ink)]"
              )}
            >
              {t("columns.pickRate")}
            </button>
            <button
              type="button"
              onClick={() => handleSort("averageRP")}
              aria-pressed={sortKey === "averageRP"}
              className={cn(
                "min-h-9 whitespace-nowrap text-right font-semibold transition-colors",
                sortKey === "averageRP"
                  ? "text-[var(--color-accent-foreground)]"
                  : "text-[var(--studio-muted)] hover:text-[var(--studio-ink)]"
              )}
            >
              {t("sort.averageRP")}
            </button>
          </div>

          {/* Mobile rows */}
          <div className="divide-y divide-[var(--studio-rule)]">
            {isLoading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="grid grid-cols-[30px_minmax(0,1fr)_56px_56px_64px] items-center gap-1.5 px-3 py-2.5"
                >
                  <Skeleton className="h-4 w-5 shrink-0 bg-[var(--studio-raised)]" />
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Skeleton className="h-5 w-5 rounded shrink-0 bg-[var(--studio-raised)]" />
                    <Skeleton className="h-8 w-8 rounded-[6px] shrink-0 bg-[var(--studio-raised)]" />
                    <Skeleton className="h-3 w-16 bg-[var(--studio-raised)]" />
                  </div>
                  <Skeleton className="ml-auto h-3 w-10 bg-[var(--studio-raised)]" />
                  <Skeleton className="ml-auto h-3 w-10 bg-[var(--studio-raised)]" />
                  <Skeleton className="ml-auto h-3 w-12 bg-[var(--studio-raised)]" />
                </div>
              ))
            ) : visible.length === 0 ? (
              <div className="text-center text-sm text-[var(--studio-muted)] py-12">
                {t("empty")}
              </div>
            ) : (
              visible.map((char) => {
                const key = `${char.code}-${char.weaponCode}`;
                return (
                  <div
                    key={key}
                    className={cn(
                      "relative grid grid-cols-[30px_minmax(0,1fr)_56px_56px_64px] items-center gap-1.5 px-3 py-2.5 cursor-pointer touch-manipulation transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-accent-foreground)]",
                      char.rank <= 3
                        ? "bg-[var(--color-accent)]/[0.04] active:bg-[var(--color-accent)]/[0.08]"
                        : "active:bg-[var(--studio-raised)]"
                    )}
                    role="link"
                    tabIndex={0}
                    onClick={() => {
                      navigateToCharacter(char);
                    }}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        navigateToCharacter(char);
                      }
                    }}
                  >
                    {/* Rank */}
                    <div className="flex flex-col items-center gap-0.5 text-center">
                      <span
                        className={cn(
                          "text-xs font-bold leading-none tabular-nums",
                          char.rank <= 3
                            ? "text-[var(--color-accent-foreground)]"
                            : "text-[var(--studio-muted)]"
                        )}
                      >
                        {char.rank}
                      </span>
                      <RankChangeIndicator change={char.rankChange} />
                    </div>
                    {/* Tier & Character */}
                    <div className="flex min-w-0 items-center gap-1.5">
                      <TierBadge
                        tier={char.tier}
                        className="h-5 min-w-7 px-1 text-[10px] shrink-0"
                      />
                      <div className="relative h-8 w-8 shrink-0">
                        <span className="absolute inset-0 overflow-hidden rounded-[6px] border border-[var(--studio-rule)] bg-[var(--studio-raised)]">
                          <Image
                            src={char.imageUrl}
                            alt={char.name}
                            fill
                            unoptimized
                            className="object-cover"
                            sizes="32px"
                          />
                        </span>
                        {char.hasWeaponIcon ? (
                          <span className="weapon-icon-backdrop absolute -bottom-1 -right-1 z-10 grid h-3.5 w-3.5 place-items-center rounded-[2px] border shadow-sm">
                            <WeaponIconSprite code={char.weaponCode} size={10} />
                          </span>
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="truncate text-xs font-bold leading-tight text-[var(--studio-ink)]">
                            {char.name}
                          </p>
                          {char.patchNote &&
                            (() => {
                              const badge = getPatchChangeBadge(char.patchNote);
                              const BadgeIcon = badge.icon;
                              return (
                                <button
                                  type="button"
                                  aria-label={`${t("patchNoteButton", {
                                    patch: char.patchNote.patch,
                                  })} · ${badge.label}`}
                                  onClick={(e) => togglePatchNote(e, key)}
                                  aria-expanded={activeKey === key}
                                  data-patch-change={badge.kind}
                                  className={cn(
                                    "tier-ranking-change tier-ranking-change--icon relative grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[4px] border transition-colors after:absolute after:-inset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent-foreground)]",
                                    badge.className
                                  )}
                                >
                                  <BadgeIcon
                                    className="tier-ranking-change__icon h-2.5 w-2.5"
                                    strokeWidth={2.2}
                                    aria-hidden="true"
                                  />
                                  <span className="tier-ranking-change__sym hidden" aria-hidden="true">
                                    {badge.symbol}
                                  </span>
                                  <span className="sr-only">{badge.label}</span>
                                </button>
                              );
                            })()}
                        </div>
                        <div className="tier-ranking-sub flex min-w-0 items-center gap-2">
                          <p className="shrink-0 truncate text-[10px] text-[var(--studio-muted)]">
                            {char.weaponName}
                          </p>
                          {char.risingEvidence ? (
                            <RisingReason evidence={char.risingEvidence} />
                          ) : null}
                        </div>
                      </div>
                    </div>
                    {/* Win Rate */}
                    <div className="text-right">
                      <span className="block text-xs font-bold tabular-nums text-[var(--studio-ink)]">
                        {char.rising ? (
                          <span className="tier-ranking-rise">{tRising("badge")}</span>
                        ) : null}
                        {char.winRate.toFixed(1)}%
                      </span>
                      <DeltaIndicator
                        current={char.winRate}
                        previous={char.prev?.winRate}
                        suffix="%p"
                      />
                    </div>
                    {/* Pick Rate */}
                    <div className="text-right">
                      <span className="block text-xs font-bold tabular-nums text-[var(--studio-ink)]">
                        {char.pickRate.toFixed(1)}%
                      </span>
                      <DeltaIndicator
                        current={char.pickRate}
                        previous={char.prev?.pickRate}
                        suffix="%p"
                      />
                    </div>
                    {/* Average RP */}
                    <div className="text-right">
                      <span className="block text-xs font-bold tabular-nums text-[var(--studio-ink)]">
                        {char.averageRP >= 0 ? "+" : ""}
                        {char.averageRP.toFixed(1)}
                      </span>
                      <DeltaIndicator
                        current={char.averageRP}
                        previous={char.prev?.averageRP}
                        suffix=" RP"
                      />
                    </div>
                    {char.patchNote && activeKey === key && (
                      <PatchNoteTooltip patchNote={char.patchNote} />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* ── 전체 보기 토글 ── */}
      {!isLoading && hasMore && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="lolps-more-button">
          <span>{showAll ? t("collapse") : t("showAll", { count: filtered.length })}</span>
          {showAll ? (
            <ChevronUp className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  );
}

/* ─── Sortable Table Header ─── */

function SortableHead({
  label,
  sortKey,
  currentKey,
  dir,
  onSort,
  className,
  tooltip,
}: {
  label: string;
  sortKey: SortKey;
  currentKey: SortKey;
  dir: SortDir;
  onSort: (key: SortKey) => void;
  className?: string;
  tooltip?: string;
}) {
  const isActive = currentKey === sortKey;
  return (
    <TableHead
      aria-sort={isActive ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={cn("px-2", className)}
    >
      <button
        type="button"
        data-voc-action="tier_ranking_sort"
        className={cn(
          "group/th inline-flex min-h-10 w-full select-none items-center gap-1 whitespace-nowrap text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent-foreground)]",
          className?.includes("text-right")
            ? "justify-end"
            : className?.includes("text-left")
              ? "justify-start"
              : "justify-center",
          isActive
            ? "text-[var(--color-accent-foreground)]"
            : "text-[var(--studio-muted)] hover:text-[var(--studio-ink)]"
        )}
        onClick={() => onSort(sortKey)}
        aria-label={tooltip ? `${label} — ${tooltip}` : label}
      >
        {label}
        {tooltip && (
          <CircleHelp
            className="h-3 w-3 shrink-0 opacity-60 text-[var(--studio-muted)]"
            aria-hidden="true"
          />
        )}
        {isActive ? (
          dir === "asc" ? (
            <ArrowUp
              className="h-3 w-3 shrink-0 text-[var(--color-accent-foreground)]"
              aria-hidden="true"
            />
          ) : (
            <ArrowDown
              className="h-3 w-3 shrink-0 text-[var(--color-accent-foreground)]"
              aria-hidden="true"
            />
          )
        ) : (
          <ArrowUpDown
            className="h-3 w-3 shrink-0 opacity-0 group-hover/th:opacity-60 group-focus-visible/th:opacity-60 text-[var(--studio-muted)]"
            aria-hidden="true"
          />
        )}
      </button>
    </TableHead>
  );
}
