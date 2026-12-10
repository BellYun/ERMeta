"use client";

import {
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { type CSSProperties, useId, useState } from "react";
import {
  isMainstreamPowerBuild,
  type CharacterLabBuild,
  type CharacterMatchup,
  type CharacterPowerRank,
  type CharacterRadar,
  type CharacterResilience,
} from "@/features/character/lib/characterAnalysisData";
import {
  buildFallbackMap,
  getCharacterMiniWebpUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { Link } from "@/i18n/navigation";
import { createSmoothSpline } from "@/shared/lib/smoothSpline";
import { useL10n } from "@/shared/providers/L10nProvider";
import styles from "./CharacterAnalysis.module.css";

export { createSmoothSpline } from "@/shared/lib/smoothSpline";

const FALLBACK_NAMES = buildFallbackMap();
const percent = (value: number | null | undefined) =>
  value == null ? "—" : `${value.toFixed(1)}%`;
const toTopPercent = (rank: number, total: number) =>
  Math.min(100, Math.max(1, Math.round((rank / Math.max(1, total)) * 100)));

function RadarChart({ radar }: { radar: CharacterRadar | null }) {
  const t = useTranslations("characterRebuild");
  if (!radar) return null;

  const axes = [
    { key: "skillFirepower", label: t("radar.skillFirepower"), value: radar.skillFirepower },
    { key: "basicAttackDPS", label: t("radar.basicAttackDPS"), value: radar.basicAttackDPS },
    { key: "ccContribution", label: t("radar.ccContribution"), value: radar.ccContribution },
    { key: "visionControl", label: t("radar.visionControl"), value: radar.visionControl },
    { key: "killDecisiveness", label: t("radar.killDecisiveness"), value: radar.killDecisiveness },
    { key: "survivability", label: t("radar.survivability"), value: radar.survivability },
  ];

  const cx = 150;
  const cy = 135;
  const maxR = 76;

  const getCoords = (index: number, val: number) => {
    const angle = -Math.PI / 2 + (index * Math.PI) / 3;
    const r = (Math.max(10, Math.min(100, val)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const getLabelCoords = (index: number) => {
    const angle = -Math.PI / 2 + (index * Math.PI) / 3;
    const r = maxR + 25;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const dataPolygon = axes
    .map((axis, i) => {
      const { x, y } = getCoords(i, axis.value);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className={styles.radarCard}>
      <h3 className="mb-2 text-xs font-bold text-[var(--studio-ink)] tracking-wider">
        {t("radar.title")}
      </h3>
      <svg
        viewBox="0 0 300 270"
        className={styles.radarSvg}
        role="img"
        aria-label={t("radar.title")}
      >
        {/* Background Grids */}
        {[0.25, 0.5, 0.75, 1].map((scale) => {
          const points = [0, 1, 2, 3, 4, 5]
            .map((i) => {
              const angle = -Math.PI / 2 + (i * Math.PI) / 3;
              const r = maxR * scale;
              return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
            })
            .join(" ");
          return <polygon key={scale} points={points} className={styles.radarGridPolygon} />;
        })}

        {/* Spokes */}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const angle = -Math.PI / 2 + (i * Math.PI) / 3;
          return (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={(cx + maxR * Math.cos(angle)).toFixed(1)}
              y2={(cy + maxR * Math.sin(angle)).toFixed(1)}
              className={styles.radarWebLine}
            />
          );
        })}

        {/* Data Polygon */}
        <polygon points={dataPolygon} className={styles.radarDataPolygon} />

        {/* Points & Labels */}
        {axes.map((axis, i) => {
          const pt = getCoords(i, axis.value);
          const lbl = getLabelCoords(i);
          return (
            <g key={axis.key}>
              <circle
                cx={pt.x.toFixed(1)}
                cy={pt.y.toFixed(1)}
                r="3.5"
                className={styles.radarPoint}
              />
              <text x={lbl.x.toFixed(1)} y={lbl.y.toFixed(1)} className={styles.radarLabel}>
                {axis.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function OverviewMetrics({ build }: { build: CharacterLabBuild | null }) {
  return <RadarChart radar={build?.radar ?? null} />;
}

export function PowerCurve({
  build,
  pickRate,
}: {
  build: CharacterLabBuild | null;
  pickRate?: number | null;
}) {
  const t = useTranslations("characterRebuild");
  const id = useId();
  const [activePointKey, setActivePointKey] = useState<string | null>(null);
  const points = build?.power.ranks ?? [];
  const hasRank = (point: CharacterPowerRank): point is CharacterPowerRank & { rank: number } =>
    point.rank != null && point.total > 0;
  const available = points.filter(hasRank);
  const title = t("rankPower.title");
  if (!build || !isMainstreamPowerBuild(build.sampleGames, pickRate) || !available.length)
    return null;
  const peak = available.reduce((best, point) => (point.rank < best.rank ? point : best));
  const lowest = available.reduce((worst, point) => (point.rank > worst.rank ? point : worst));
  const trough = lowest.rank !== peak.rank ? lowest : null;
  const phaseLabel = (phase: string) => t(`phases.${phase}`);
  const phaseRankLabel = (point: (typeof available)[number]) =>
    t("rankPower.phaseRank", {
      phase: phaseLabel(point.phase),
      percent: toTopPercent(point.rank, point.total),
    });
  const total = Math.max(...available.map((point) => point.total));
  const daily = build.power.metric === "killShare";
  const gradientId = `${id}-powerArea`;
  const tooltipId = `${id}-tooltip`;
  const x = (index: number) => (points.length === 1 ? 50 : (index * 100) / (points.length - 1));
  // A shared rank axis: first place is always at the top, never zero or an absolute metric.
  const y = (rank: number) => 44 + ((rank - 1) / Math.max(1, total - 1)) * 100;
  const ticks = [...new Set([1, Math.ceil(total / 2), total])];
  const plotPoints = points.map((point, index) => {
    const phase = phaseLabel(point.phase);
    const position = `${x(index)}%`;
    const key = `${build.buildKey}-${point.phase}`;
    if (!hasRank(point)) return { key, phase, position, marker: null };

    const topPercent = toTopPercent(point.rank, point.total);
    return {
      key,
      phase,
      position,
      marker: {
        rank: point.rank,
        y: y(point.rank),
        isPeak: point === peak,
        topPercent,
        detail: t("rankPower.value", { rank: point.rank, total: point.total, percent: topPercent }),
      },
    };
  });
  const activePoint = plotPoints.find((point) => point.key === activePointKey);
  const segments: { x: number; y: number }[][] = [];
  plotPoints.forEach(({ marker }, index) => {
    if (!marker) return;
    if (index === 0 || !plotPoints[index - 1].marker) segments.push([]);
    segments[segments.length - 1].push({ x: x(index), y: marker.y });
  });
  const path = segments.map((segment) => createSmoothSpline(segment)).join(" ");
  const areaPath = segments
    .filter((segment) => segment.length > 1)
    .map(
      (segment) =>
        `${createSmoothSpline(segment)} L${segment[segment.length - 1].x},144 L${segment[0].x},144 Z`
    )
    .join(" ");
  return (
    <section
      className={styles.powerCard}
      aria-labelledby={`${id}-heading`}
      data-analysis-section="power"
      data-build-key={build.buildKey}
    >
      <header className={styles.studioHeading}>
        <h2 id={`${id}-heading`}>
          <TrendingUp size={16} aria-hidden="true" />
          {title}
        </h2>
        <p className={styles.powerMeta}>
          <span className={styles.powerMetaBadge}>{t("rankPower.cohort")}</span>
          <span>{t("rankPower.cohortSize", { total })}</span>
        </p>
      </header>
      <div className={styles.powerExtremes}>
        <span className={styles.powerPill} data-tone="high">
          <Trophy aria-hidden="true" size={13} />
          <span className="sr-only">{t("rankPower.peak")} · </span>
          {phaseRankLabel(peak)}
        </span>
        {trough && (
          <span className={styles.powerPill} data-tone="low">
            <TrendingDown aria-hidden="true" size={13} />
            <span className="sr-only">{t("rankPower.trough")} · </span>
            {phaseRankLabel(trough)}
          </span>
        )}
      </div>
      <div className={styles.powerChartScroll} role="region" aria-label={title} tabIndex={0}>
        <div className={styles.powerChart} data-daily={daily || undefined}>
          <svg height="196" className={styles.powerAxis} aria-hidden="true">
            {ticks.map((rank) => {
              const label = rank === 1 ? "top" : rank === total ? "bottom" : "middle";
              return (
                <g key={rank}>
                  <line
                    x1="64"
                    x2="100%"
                    y1={y(rank)}
                    y2={y(rank)}
                    className={styles.powerGridLine}
                    strokeDasharray="4 4"
                  />
                  <text x="0" y={y(rank) + 4} className={styles.powerAxisLabel}>
                    {t(`rankPower.${label}`)}
                  </text>
                </g>
              );
            })}
          </svg>
          <svg
            height="196"
            className={styles.powerPlot}
            role="img"
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-desc`}
          >
            <title id={`${id}-title`}>{title}</title>
            <desc id={`${id}-desc`}>
              {plotPoints
                .map(({ phase, marker }) => `${phase}: ${marker?.detail ?? "—"}`)
                .join(", ")}
            </desc>
            <defs>
              <linearGradient
                id={gradientId}
                x1="0"
                y1="44"
                x2="0"
                y2="144"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="var(--studio-accent)" stopOpacity="0.22" />
                <stop offset="100%" stopColor="var(--studio-accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Only geometry stretches: labels and ring markers keep their size on mobile. */}
            <svg
              viewBox="0 0 100 196"
              width="100%"
              height="196"
              preserveAspectRatio="none"
              className={styles.powerGeometry}
            >
              {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
              <path d={path} className={styles.rankLine} vectorEffect="non-scaling-stroke" />
            </svg>
            {plotPoints.map(({ key, phase, position, marker }) => (
              <g key={key}>
                {marker && (
                  <g data-rank={marker.rank} data-peak={marker.isPeak || undefined}>
                    {marker.isPeak && (
                      <circle cx={position} cy={marker.y} r="10" className={styles.powerPeakRing} />
                    )}
                    <circle
                      cx={position}
                      cy={marker.y}
                      r={marker.isPeak ? 5 : 4}
                      className={styles.rankPoint}
                    />
                    <svg
                      x={position}
                      y={marker.y - 34}
                      width="1"
                      height="22"
                      className={styles.powerRankTag}
                    >
                      <rect x="-25" width="50" height="22" rx="7" />
                      <text x="0" y="15" textAnchor="middle">
                        {marker.topPercent}%
                      </text>
                    </svg>
                  </g>
                )}
                <text x={position} y="180" textAnchor="middle" className={styles.powerPhaseLabel}>
                  {phase}
                </text>
              </g>
            ))}
          </svg>
          <div className={styles.powerPointTargets}>
            {plotPoints.map(({ key, phase, position, marker }) => {
              if (!marker) return null;
              const clearActive = () =>
                setActivePointKey((current) => (current === key ? null : current));
              return (
                <button
                  key={key}
                  type="button"
                  className={styles.powerPointTarget}
                  style={{ left: position, top: marker.y - 34 }}
                  aria-label={phase}
                  aria-describedby={activePoint?.key === key ? tooltipId : undefined}
                  onMouseEnter={() => setActivePointKey(key)}
                  onMouseLeave={clearActive}
                  onFocus={() => setActivePointKey(key)}
                  onBlur={clearActive}
                  onClick={() => setActivePointKey(key)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && activePoint?.key === key) {
                      event.stopPropagation();
                      clearActive();
                    }
                  }}
                />
              );
            })}
            {activePoint?.marker && (
              <div
                id={tooltipId}
                role="tooltip"
                className={styles.powerTooltip}
                style={
                  {
                    "--power-point-x": activePoint.position,
                    top: activePoint.marker.y + 12,
                  } as CSSProperties
                }
              >
                {activePoint.marker.detail}
              </div>
            )}
          </div>
        </div>
      </div>
      {!daily && (
        <p className={styles.powerLegend}>
          <Sun aria-hidden="true" size={13} />
          {t("day")}
          <Moon aria-hidden="true" size={13} />
          {t("night")}
        </p>
      )}
    </section>
  );
}

function MatchupList({ entries, favorable }: { entries: CharacterMatchup[]; favorable: boolean }) {
  const t = useTranslations("characterRebuild");
  const { l10n } = useL10n();
  const sorted = entries
    .toSorted((a, b) =>
      favorable ? b.advantageDelta - a.advantageDelta : a.advantageDelta - b.advantageDelta
    )
    .slice(0, 5);
  return (
    <section className={styles.matchupCard} data-favorable={favorable}>
      <header className={`${styles.studioHeading} ${styles.matchupHeading}`}>
        <h2>
          {favorable ? (
            <ShieldCheck size={16} aria-hidden="true" />
          ) : (
            <ShieldAlert size={16} aria-hidden="true" />
          )}
          {t(favorable ? "cheatSheet.easyMatchups" : "cheatSheet.hardMatchups")}
        </h2>
        <p>{t("cheatSheet.topMatchups")}</p>
      </header>
      <div className={styles.matchupLabels} aria-hidden="true">
        <span>{t("cheatSheet.opponent")}</span>
        <span>{t("encounters")}</span>
        <span>{t("killWinRate")}</span>
        <span>Δ %p</span>
      </div>
      {sorted.length ? (
        <ul className={styles.matchupRows}>
          {sorted.map((entry) => {
            const name = resolveCharacterName(entry.characterNum, l10n, FALLBACK_NAMES);
            return (
              <li key={entry.characterNum}>
                <Link href={`/character/${entry.characterNum}`} className={styles.matchupRow}>
                  <span className={styles.matchupName}>
                    <Image
                      src={getCharacterMiniWebpUrl(entry.characterNum)}
                      alt=""
                      width={32}
                      height={32}
                    />
                    <strong>{name}</strong>
                  </span>
                  <span className={styles.matchupGames}>
                    <span className="sr-only">{t("encounters")}: </span>
                    {entry.games == null
                      ? "—"
                      : t("cheatSheet.games", { count: entry.games.toLocaleString() })}
                  </span>
                  <strong className={favorable ? styles.positive : styles.negative}>
                    <span className="sr-only">{t("killWinRate")}: </span>
                    {percent(entry.winRate)}
                  </strong>
                  <span className={styles.matchupDelta}>
                    <span className="sr-only">{t("cheatSheet.delta")}: </span>
                    {entry.advantageDelta > 0 ? "+" : ""}
                    {entry.advantageDelta.toFixed(1)}%p
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.empty}>{t("matchupsUnavailable")}</p>
      )}
    </section>
  );
}

export function MatchupSplitPanel({ build }: { build: CharacterLabBuild | null }) {
  const t = useTranslations("characterRebuild");
  return (
    <div data-analysis-section="matchups" data-build-key={build?.buildKey}>
      <div className={styles.matchupSplit}>
        <MatchupList entries={build?.counters ?? []} favorable={false} />
        <MatchupList entries={build?.prey ?? []} favorable />
      </div>
      <p className={styles.cheatFootnote}>{t("cheatSheet.matchupScope")}</p>
    </div>
  );
}

export function ResilienceAnalysis({ data }: { data: CharacterResilience | null }) {
  const t = useTranslations("characterRebuild");
  if (!data || data.grade == null) return null;
  const metrics = [
    ["revivedSurvivalRate", percent(data.revivedSurvivalRate)],
    [
      "killPaceChangeRate",
      data.killPaceChangeRate == null
        ? "—"
        : `${data.killPaceChangeRate > 0 ? "+" : ""}${data.killPaceChangeRate.toFixed(1)}%`,
    ],
    ["clutchDefenseRate", percent(data.clutchDefenseRate)],
    ["crisisKillsPerGame", data.crisisKillsPerGame?.toFixed(2) ?? "—"],
    ["saviorPerGame", data.saviorPerGame?.toFixed(2) ?? "—"],
    ["escapeRate", percent(data.escapeRate)],
  ];
  return (
    <section className={styles.section}>
      <div className={styles.resilienceHeading}>
        <h2>{t("resilienceTitle")}</h2>
        <strong className={styles.grade}>{data.grade}</strong>
      </div>
      {data.style && <p className={styles.styleTag}>{t(`styles.${data.style}`)}</p>}
      {data.style && <p className={styles.hint}>{t(`styleHints.${data.style}`)}</p>}
      <dl className={styles.resilienceMetrics}>
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt>{t(label)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.hint}>
        {t("crisisSamples", {
          crisis: data.crisisGames?.toLocaleString() ?? "—",
          total: data.totalGames?.toLocaleString() ?? "—",
        })}
      </p>
      <p className={styles.hint}>{t("missingMetrics")}</p>
    </section>
  );
}

export function PowerMatchupsPanel({
  build,
  pickRate,
}: {
  build: CharacterLabBuild;
  pickRate?: number | null;
}) {
  const t = useTranslations("characterRebuild");
  return (
    <div className={styles.panelStack}>
      <PowerCurve build={build} pickRate={pickRate} />
      <p className={styles.hint}>{t("matchupHint")}</p>
      <MatchupSplitPanel build={build} />
      <ResilienceAnalysis data={build.resilience} />
    </div>
  );
}
