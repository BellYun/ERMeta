"use client";

import { Swords, TrendingDown, Trophy } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { type CSSProperties, type SyntheticEvent, useId, useRef, useState } from "react";
import {
  computeTrioDayPowerRanks,
  TRIO_POWER_MIN_GAMES,
} from "@/features/synergy/lib/trioPowerRank";
import { createSmoothSpline } from "@/shared/lib/smoothSpline";
import styles from "./TrioPerformanceCharts.module.css";

const oneDecimal = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;
const percent = { style: "percent", maximumFractionDigits: 1 } as const;
const powerHeight = 144;
const powerTop = 28;
const powerBaseline = 116;

function stopChartEvent(event: SyntheticEvent) {
  event.stopPropagation();
}

function ChartTooltip({
  id,
  position,
  children,
}: {
  id: string;
  position: number;
  children: string;
}) {
  return (
    <div
      id={id}
      role="tooltip"
      className={styles.tooltip}
      style={{ "--tooltip-position": position } as CSSProperties}
    >
      {children}
    </div>
  );
}

export function TrioPowerCurveChart({
  dayKills,
  detailGames,
}: {
  dayKills: number[];
  detailGames?: number;
}) {
  const t = useTranslations("synergyComboCard.performance");
  const format = useFormatter();
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-desc`;
  const gradientId = `${id}-area`;
  const tooltipId = `${id}-tooltip`;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeBeforePointerDown = useRef<number | null>(null);
  const avgTotalKills = dayKills.reduce((sum, kills) => sum + kills, 0);
  const { ranks, cohortSize } = computeTrioDayPowerRanks(dayKills);
  const peakRank = Math.min(...ranks);
  const troughRank = Math.max(...ranks);
  const y = (rank: number) =>
    powerTop + ((rank - 1) / Math.max(1, cohortSize - 1)) * (powerBaseline - powerTop);
  const ticks = [...new Set([1, Math.ceil(cohortSize / 2), cohortSize])];
  const toTopPercent = (rank: number) =>
    Math.min(100, Math.max(1, Math.round((rank / Math.max(1, cohortSize)) * 100)));
  const points = ranks.map((rank, index) => {
    const day = index === 3 ? t("lastDay") : t("day", { day: index + 1 });
    const topPercent = toTopPercent(rank);
    return {
      x: 6 + (76 * index) / Math.max(1, ranks.length - 1),
      y: y(rank),
      day,
      rank,
      topPercent,
      tooltip: t("dayRankDetail", {
        day,
        percent: topPercent,
        rank,
        total: cohortSize,
        kills: format.number(dayKills[index], oneDecimal),
      }),
    };
  });
  const peak = points[ranks.indexOf(peakRank)];
  const trough = troughRank === peakRank ? undefined : points[ranks.indexOf(troughRank)];
  const activePoint = activeIndex === null ? undefined : points[activeIndex];
  const path = createSmoothSpline(points, { clampY: true });
  const areaPath = path && `${path} V${powerBaseline} H${points[0].x} Z`;

  return (
    <section aria-labelledby={titleId} className={styles.panel}>
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <div className={styles.titleGroup}>
            <h3 id={titleId} className={styles.title}>
              {t("powerTitle")}
            </h3>
            <span className={styles.betaBadge}>BETA</span>
          </div>
          <span className={styles.killsHero}>
            <Swords size={13} aria-hidden="true" />
            {t("totalKills", { kills: format.number(avgTotalKills, oneDecimal) })}
          </span>
        </div>
        <p className={styles.meta}>
          {t("cohort", { minGames: TRIO_POWER_MIN_GAMES, total: cohortSize })}
          {detailGames === undefined ? null : ` · ${t("detailGames", { count: detailGames })}`}
        </p>
        <div className={styles.badges}>
          {peak && (
            <span className={`${styles.badge} ${styles.peakBadge}`}>
              <Trophy size={12} aria-hidden="true" />
              <span className="sr-only">{t("peak")} · </span>
              {t("dayRank", { day: peak.day, percent: peak.topPercent })}
            </span>
          )}
          {trough && (
            <span className={styles.badge}>
              <TrendingDown size={12} aria-hidden="true" />
              <span className="sr-only">{t("trough")} · </span>
              {t("dayRank", { day: trough.day, percent: trough.topPercent })}
            </span>
          )}
        </div>
      </header>
      <div className={styles.powerChart}>
        <svg width="100%" height={powerHeight} aria-hidden="true">
          {ticks.map((tick) => (
            <text
              key={tick}
              x="0"
              y={y(tick)}
              dominantBaseline="middle"
              className={styles.powerAxisLabel}
            >
              {t(tick === 1 ? "axisTop" : tick === cohortSize ? "axisBottom" : "axisMiddle")}
            </text>
          ))}
        </svg>
        <div className={styles.powerPlot}>
          <svg
            className={styles.powerGraphic}
            width="100%"
            height={powerHeight}
            role="img"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
          >
            <desc id={descriptionId}>{points.map(({ tooltip }) => tooltip).join(", ")}</desc>
            <defs>
              <linearGradient
                id={gradientId}
                x1="0"
                y1={powerTop}
                x2="0"
                y2={powerBaseline}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" className={styles.powerGradientStop} stopOpacity="0.28" />
                <stop offset="100%" className={styles.powerGradientStop} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((tick) => (
              <line
                key={tick}
                x1="0"
                x2="100%"
                y1={y(tick)}
                y2={y(tick)}
                className={styles.powerGridLine}
                strokeDasharray="4 4"
              />
            ))}
            {/* Only the paths stretch so markers and labels stay legible on narrow cards. */}
            <svg
              width="100%"
              height={powerHeight}
              viewBox={`0 0 100 ${powerHeight}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d={areaPath} fill={`url(#${gradientId})`} />
              <path d={path} className={styles.powerLine} vectorEffect="non-scaling-stroke" />
            </svg>
            {activePoint && (
              <line
                x1={`${activePoint.x}%`}
                x2={`${activePoint.x}%`}
                y1={powerTop}
                y2={powerBaseline}
                className={styles.powerGuideLine}
                strokeDasharray="3 3"
              />
            )}
            {points.map((point) => {
              const { x, y: pointY, day, rank, topPercent } = point;
              const pointX = `${x}%`;
              const isPeak = point === peak;
              const isActive = point === activePoint;
              return (
                <g key={day} data-rank={rank} data-peak={isPeak || undefined}>
                  {isPeak && (
                    <circle cx={pointX} cy={pointY} r="9" className={styles.powerPeakRing} />
                  )}
                  <circle
                    cx={pointX}
                    cy={pointY}
                    r={isActive ? 6.5 : isPeak ? 4.5 : 3.5}
                    className={styles.powerPoint}
                    data-active={isActive || undefined}
                  />
                  <text
                    x={pointX}
                    y={pointY - 14}
                    textAnchor="middle"
                    className={styles.powerRankLabel}
                  >
                    {topPercent}%
                  </text>
                  <text
                    x={pointX}
                    y={powerHeight - 5}
                    textAnchor="middle"
                    className={styles.dayLabel}
                  >
                    {day}
                  </text>
                </g>
              );
            })}
          </svg>
          <div
            className={styles.powerHitTargets}
            style={{ top: powerTop, height: powerBaseline - powerTop }}
            onPointerUp={stopChartEvent}
          >
            {points.map(({ x, day }, index) => {
              const left = index === 0 ? 0 : (points[index - 1].x + x) / 2;
              const right = index === points.length - 1 ? 100 : (x + points[index + 1].x) / 2;
              const clearActive = () =>
                setActiveIndex((current) => (current === index ? null : current));
              return (
                <button
                  key={day}
                  type="button"
                  className={styles.powerHitTarget}
                  style={{ left: `${left}%`, width: `${right - left}%` }}
                  aria-label={day}
                  aria-describedby={activeIndex === index ? tooltipId : undefined}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseLeave={clearActive}
                  onFocus={() => setActiveIndex(index)}
                  onBlur={clearActive}
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    // A tap can focus or mouse-enter the button before the click arrives.
                    activeBeforePointerDown.current = activeIndex;
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    const previous =
                      event.detail === 0 ? activeIndex : activeBeforePointerDown.current;
                    setActiveIndex(previous === index ? null : index);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && activeIndex === index) {
                      event.stopPropagation();
                      clearActive();
                    }
                  }}
                />
              );
            })}
          </div>
        </div>
        {activePoint && (
          <ChartTooltip id={tooltipId} position={activePoint.x / 100}>
            {activePoint.tooltip}
          </ChartTooltip>
        )}
      </div>
    </section>
  );
}

export function RankDistributionBar({ rankCounts }: { rankCounts: number[] }) {
  const t = useTranslations("synergyComboCard.performance");
  const format = useFormatter();
  const titleId = useId();
  const tooltipId = `${titleId}-tooltip`;
  const [activeRank, setActiveRank] = useState<number | null>(null);
  const detailGames = rankCounts.reduce((sum, count) => sum + count, 0);
  if (detailGames === 0) return null;

  const detailAvgRank =
    rankCounts.reduce((sum, count, index) => sum + (index + 1) * count, 0) / detailGames;
  const top3Rate = rankCounts.slice(0, 3).reduce((sum, count) => sum + count, 0) / detailGames;
  const maxCount = Math.max(...rankCounts);
  const ranks = rankCounts.map((count, index) => ({
    count,
    place: index + 1,
    label: t("rank", { rank: index + 1 }),
    games: t("rankGames", { count }),
    share: format.number(count / detailGames, percent),
  }));
  const activeColumn = activeRank === null ? undefined : ranks[activeRank - 1];

  return (
    <section aria-labelledby={titleId} className={styles.panel}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <h3 id={titleId} className={styles.title}>
            {t("rankTitle")}
          </h3>
          <span className={styles.betaBadge}>BETA</span>
        </div>
        <p className={styles.meta}>{t("detailGames", { count: detailGames })}</p>
        <div className={styles.badges}>
          <span className={styles.badge}>
            {t("avgRank", { avgRank: format.number(detailAvgRank, oneDecimal) })}
          </span>
          <span className={`${styles.badge} ${styles.top3Badge}`}>
            {t("top3Rate", {
              top3Rate: format.number(top3Rate, { ...oneDecimal, style: "percent" }),
            })}
          </span>
        </div>
      </header>
      <div className={styles.rankChart}>
        <ol
          role="list"
          className={styles.rankBars}
          onClick={stopChartEvent}
          onPointerDown={stopChartEvent}
          onPointerUp={stopChartEvent}
        >
          {ranks.map(({ count, place, label, games, share }) => {
            const isActive = activeRank === place;
            const clearActive = () =>
              setActiveRank((current) => (current === place ? null : current));
            return (
              <li
                key={place}
                className={styles.rankColumn}
                data-rank-band={place <= 3 ? "top" : place <= 6 ? "middle" : "bottom"}
                data-active={isActive || undefined}
                tabIndex={0}
                aria-describedby={isActive ? tooltipId : undefined}
                onMouseEnter={() => setActiveRank(place)}
                onMouseLeave={clearActive}
                onFocus={() => setActiveRank(place)}
                onBlur={clearActive}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && isActive) {
                    event.stopPropagation();
                    clearActive();
                  }
                }}
              >
                <span aria-hidden="true" className={styles.rankPlot}>
                  <span
                    className={styles.rankBar}
                    style={{ height: `${(count / maxCount) * 100}%` }}
                  >
                    {count > 0 && <span className={styles.share}>{share}</span>}
                  </span>
                </span>
                <span className={styles.rankLabel}>{label}</span>
                <span className="sr-only">{`${games} · ${share}`}</span>
              </li>
            );
          })}
        </ol>
        {activeColumn && (
          <ChartTooltip id={tooltipId} position={(activeColumn.place - 0.5) / 8}>
            {`${activeColumn.label} · ${activeColumn.games} · ${activeColumn.share}`}
          </ChartTooltip>
        )}
      </div>
    </section>
  );
}

export function TrioDetailCollectingNotice() {
  const t = useTranslations("synergyComboCard.performance");
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={styles.panel}>
      <div className={styles.titleGroup}>
        <h3 id={titleId} className={styles.title}>
          {t("collectingTitle")}
        </h3>
        <span className={styles.betaBadge}>BETA</span>
      </div>
      <p className={styles.meta}>{t("collectingDescription")}</p>
    </section>
  );
}
