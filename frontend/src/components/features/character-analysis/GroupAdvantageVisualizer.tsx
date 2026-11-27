"use client";

import { Crosshair, HeartPulse, Shield, Swords, Timer } from "lucide-react";
import type { GroupEnrichmentData } from "@/components/features/lab/GroupCombatVisualCard";
import styles from "./CharacterAnalysis.module.css";

interface AdvantageStats {
  radar: {
    firepower: number;
    killDecisiveness: number;
    ccContribution: number;
    survivability: number;
    lateGamePower: number;
  };
  clutchStyle?: string | null;
  rangeProfile?: string | null;
  combatPlan?: string | null;
}

interface Props {
  enrichment?: GroupEnrichmentData | null;
  characterStats?: AdvantageStats | null;
  characterName?: string;
  weaponName?: string;
  groupName: string;
  role?: string;
  source: string;
}

export function GroupAdvantageVisualizer({
  enrichment,
  characterStats,
  characterName,
  weaponName,
  groupName,
  role = "전사",
  source,
}: Props) {
  const radar = characterStats?.radar ?? enrichment?.radar;
  if (!radar) return null;
  const clutchStyle = characterStats?.clutchStyle ?? enrichment?.clutchStyle;
  const rangeProfile = characterStats?.rangeProfile ?? enrichment?.rangeProfile;
  const combatPlan = characterStats?.combatPlan ?? enrichment?.combatPlan;

  const title =
    characterName && weaponName
      ? `${characterName} (${weaponName}) 실전 전투 특성 지표`
      : `${groupName} (${role}) 실전 특성 지표`;

  const metrics = [
    {
      key: "firepower",
      label: "전투 화력",
      desc: "분당 총 피해량(DPM)",
      value: radar.firepower,
      icon: Swords,
      color: "var(--studio-accent)",
    },
    {
      key: "killDecisiveness",
      label: "킬 결정력",
      desc: "딜량 대비 막타 킬 비율",
      value: radar.killDecisiveness,
      icon: Crosshair,
      color: "var(--cheat-danger)",
    },
    {
      key: "ccContribution",
      label: "군중 제어",
      desc: "분당 상대 무력화 시간",
      value: radar.ccContribution,
      icon: Shield,
      color: "var(--advantage-control)",
    },
    {
      key: "survivability",
      label: "생존 체급",
      desc: "데스당 버틴 총 피해량",
      value: radar.survivability,
      icon: HeartPulse,
      color: "var(--studio-positive)",
    },
    {
      key: "lateGamePower",
      label: "후반 왕귀력",
      desc: "4일차+ 막금구 킬 점유율",
      value: radar.lateGamePower,
      icon: Timer,
      color: "var(--advantage-late)",
    },
  ];

  const topMetrics = [...metrics].sort((a, b) => b.value - a.value).slice(0, 2);

  // 5각 레이더 다이어그램 파라미터 (시원한 오리지널 스케일)
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 78;

  const points = metrics.map((metric, i) => {
    const angle = ((Math.PI * 2) / metrics.length) * i - Math.PI / 2;
    const r = (metric.value / 100) * radius;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle), angle };
  });

  const polygonPointsStr = points
    .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(" ");

  const gridLevels = [0.25, 0.5, 0.75, 1];

  const rangeProfileLabel =
    rangeProfile === "long" ? "초장거리" : rangeProfile === "melee" ? "근접 난전" : "중거리 카이팅";

  const combatPlanLabel =
    combatPlan === "dive"
      ? "후열 침투"
      : combatPlan === "peel"
        ? "진입 차단"
        : combatPlan === "zoneControl"
          ? "전장 장악"
          : "사선 일치";

  const clutchStyleLabel =
    clutchStyle === "CLUTCH_CARRY"
      ? "1v多 역전형"
      : clutchStyle === "SURVIVAL_RUNNER"
        ? "생환 러너"
        : clutchStyle === "VULNERABLE"
          ? "사출 주의"
          : "전술 균형형";

  return (
    <div className={styles.groupAdvantage}>
      <header className={styles.advantageHeader}>
        <h4 className={styles.advantageTitle}>{title}</h4>
        <p className={styles.advantageSubtitle}>{source}</p>
      </header>
      {rangeProfile || combatPlan || clutchStyle ? (
        <div className={styles.advantageBadges}>
          {rangeProfile ? <span>사거리 · {rangeProfileLabel}</span> : null}
          {combatPlan ? <span>플랜 · {combatPlanLabel}</span> : null}
          {clutchStyle ? <span>클러치 · {clutchStyleLabel}</span> : null}
        </div>
      ) : null}

      <div className={styles.advantageCharts}>
        {/* 상단: 5각 전투 레이더 다이어그램 */}
        <div className={styles.advantageRadarPanel}>
          <h5 className={styles.advantageChartTitle}>5각 전투 레이더 다이어그램</h5>
          <svg
            viewBox={`0 0 ${size} ${size}`}
            className={styles.advantageRadar}
            role="img"
            aria-label={`${title} 5축 실전 특성 레이더`}
          >
            {/* 그리드 다각형 */}
            {gridLevels.map((lvl) => {
              const r = radius * lvl;
              const pts = metrics
                .map((_, i) => {
                  const angle = ((Math.PI * 2) / metrics.length) * i - Math.PI / 2;
                  return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
                })
                .join(" ");
              return (
                <polygon
                  key={lvl}
                  points={pts}
                  fill="none"
                  stroke="var(--studio-rule)"
                  strokeWidth="1"
                  strokeDasharray={lvl < 1.0 ? "2,2" : undefined}
                  opacity={0.7}
                />
              );
            })}

            {/* 축 라인 */}
            {metrics.map((_, i) => {
              const angle = ((Math.PI * 2) / metrics.length) * i - Math.PI / 2;
              const x2 = cx + radius * Math.cos(angle);
              const y2 = cy + radius * Math.sin(angle);
              return (
                <line
                  key={i}
                  x1={cx}
                  y1={cy}
                  x2={x2}
                  y2={y2}
                  stroke="var(--studio-rule)"
                  strokeWidth="1"
                  opacity={0.5}
                />
              );
            })}

            {/* 데이터 다각형 영역 */}
            <polygon
              points={polygonPointsStr}
              fill="var(--studio-accent)"
              fillOpacity={0.25}
              stroke="var(--studio-accent)"
              strokeWidth="2"
            />

            {/* 데이터 포인트 원 및 레이블 */}
            {points.map((p, i) => {
              const m = metrics[i];
              const labelRadius = radius + 22;
              const lx = cx + labelRadius * Math.cos(p.angle);
              const ly = cy + labelRadius * Math.sin(p.angle);

              return (
                <g key={m.key}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={3.5}
                    fill="var(--studio-accent)"
                    stroke="var(--studio-surface)"
                    strokeWidth="1.5"
                  />
                  <text
                    x={lx}
                    y={ly - 2}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className={styles.advantageRadarLabel}
                  >
                    {m.label}
                  </text>
                  <text
                    x={lx}
                    y={ly + 10}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className={styles.advantageRadarValue}
                  >
                    {m.value}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* 하단: 5대 전투력 파워 바 */}
        <div className={styles.advantageBarPanel}>
          <h5 className={styles.advantageChartTitle}>전체 실험체 대비 상대 전투 특성 지표</h5>
          <dl className={styles.advantageMetrics}>
            {metrics.map((metric) => {
              const Icon = metric.icon;
              const isTop = topMetrics.some((topMetric) => topMetric.key === metric.key);
              return (
                <div
                  key={metric.key}
                  className={styles.advantageMetric}
                  data-highlighted={isTop || undefined}
                >
                  <dt>
                    <span className={styles.advantageMetricLabel}>
                      <Icon size={16} aria-hidden="true" style={{ color: metric.color }} />
                      {metric.label}
                      {isTop && <span className={styles.advantageHighlight}>주요 강점</span>}
                    </span>
                    <span className={styles.advantageDescription}>{metric.desc}</span>
                  </dt>
                  <dd>
                    {metric.value}
                    <small> / 100</small>
                  </dd>
                  <dd className={styles.advantageTrack} aria-hidden="true">
                    <span
                      style={{
                        width: `${Math.min(100, Math.max(0, metric.value))}%`,
                        backgroundColor: metric.color,
                      }}
                    />
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      </div>
    </div>
  );
}
