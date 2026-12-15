"use client";

import Image from "next/image";
import { useState } from "react";
import { type CharacterRole, getCharacterMiniWebpUrl } from "@/features/character/lib/characterMap";
import type { ForecastCopy, ForecastRow } from "@/features/patches/lib/forecastAnalysis";
import type { ObservedTier } from "@/features/patches/lib/server/observedForecastTiers";
import { TONE_MARK } from "@/features/patches/components/PatchNoteParts";
import { TIER_DISPLAY_NAMES, TierBadge } from "@/features/rankings/components/TierBadge";
import type { RouteLocale } from "@/i18n/routing";
import fa from "./ForecastAnalysis.module.css";
import pn from "./PatchNotes.module.css";

const filters = ["all", "up", "down"] as const;
type Filter = (typeof filters)[number];
const roleFilters = ["all", "탱커", "전사", "암살자", "스킬딜러", "원거리 딜러", "지원가"] as const;
type RoleFilter = (typeof roleFilters)[number];
const sorts = ["patchOrder", "deltaRP", "deltaWin", "deltaMeta", "tier"] as const;
type Sort = (typeof sorts)[number];

function matches(row: ForecastRow, filter: Filter) {
  switch (filter) {
    case "up":
      return row.movement > 0;
    case "down":
      return row.movement < 0;
    default:
      return true;
  }
}

function sortValue(row: ForecastRow, sort: Sort) {
  switch (sort) {
    case "patchOrder":
      return -row.patchOrder;
    case "deltaRP":
      return row.delta.deltaAverageRP;
    case "deltaWin":
      return row.delta.deltaWinRate;
    case "deltaMeta":
      return row.delta.deltaMetaScore;
    case "tier":
      return "DCBAS".indexOf(row.tierMid);
  }
}

const metrics = [
  ["win", "winRate", "deltaWinRate"],
  ["top3", "top3Rate", "deltaTop3Rate"],
  ["pick", "pickRate", "deltaPickRate"],
  ["rp", "averageRP", "deltaAverageRP"],
] as const;

function deltaClass(value: number) {
  if (value > 0.005) return fa.deltaUp;
  if (value < -0.005) return fa.deltaDown;
  return fa.deltaFlat;
}

function moveKey(movement: number) {
  return movement > 0 ? "up" : movement < 0 ? "down" : undefined;
}

/** 티어 범위: 높은 티어 → 낮은 티어 순 숫자 표기 (예: 2~4) */
function tierRange(row: ForecastRow) {
  const short = (tier: string) => (TIER_DISPLAY_NAMES[tier] ?? tier).replace(/\D/g, "") || tier;
  const high = short(row.tierHigh);
  const low = short(row.tierLow);
  return high === low ? high : `${high}~${low}`;
}

const TIER_ORDER = "DCBAS";

function verdictOf(row: ForecastRow, actual: ObservedTier) {
  if (actual.tier === row.tierMid) return "hit" as const;
  const value = TIER_ORDER.indexOf(actual.tier);
  const low = TIER_ORDER.indexOf(row.tierLow);
  const high = TIER_ORDER.indexOf(row.tierHigh);
  return value >= Math.min(low, high) && value <= Math.max(low, high)
    ? ("range" as const)
    : ("miss" as const);
}

function ForecastCard({
  row,
  copy,
  locale,
  actual,
}: {
  row: ForecastRow;
  copy: ForecastCopy;
  locale: RouteLocale;
  actual?: ObservedTier;
}) {
  const verdict = actual ? verdictOf(row, actual) : null;
  const signed = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });
  const move = moveKey(row.movement);
  return (
    <article id={`forecast-${row.key}`} className={`${pn.card} ${fa.fcard}`} data-move={move}>
      <header className={fa.fcardHead}>
        <span className={pn.portrait} style={{ width: 44, height: 44, borderRadius: 11 }}>
          <Image
            src={getCharacterMiniWebpUrl(row.characterNum)}
            alt=""
            fill
            sizes="44px"
            className="object-cover"
          />
        </span>
        <div className="min-w-0">
          <h2 className={fa.fcardName}>
            {row.name} <span>{row.weapon}</span>
          </h2>
          <p className={`m-0 ${fa.fcardSample} ${pn.num}`}>
            13.2 {copy.games} {row.prev.totalGames.toLocaleString(locale)}
            {actual ? ` · 13.3 ${actual.games.toLocaleString(locale)}` : ""}
          </p>
        </div>
        <div className={fa.tierMove} aria-label={copy.tier}>
          <span className={fa.tierStep}>
            13.2
            <TierBadge tier={row.prev.tier} format="full" />
          </span>
          <span className={fa.tierArrow} data-move={move} aria-hidden="true">
            {move === "up" ? "▲" : move === "down" ? "▼" : "→"}
          </span>
          <span className={fa.tierStep}>
            {copy.tier}
            <TierBadge tier={row.tierMid} format="full" />
          </span>
          <span className={`${fa.tierRange} ${pn.num}`} title={`${copy.high}~${copy.low}`}>
            {copy.tierRangeLabel.replace("{range}", tierRange(row))}
          </span>
          {actual && verdict ? (
            <>
              <span className={fa.tierDivider} aria-hidden="true" />
              <span className={fa.tierStep}>
                {copy.actualTier}
                <TierBadge tier={actual.tier} format="full" />
              </span>
              <span className={fa.verdictPill} data-verdict={verdict}>
                {verdict === "hit" ? "✓ " : ""}
                {copy.verdict[verdict]}
              </span>
            </>
          ) : null}
        </div>
      </header>

      <div className={fa.fcardBody}>
        <section className={fa.fcardWhy}>
          <p className={fa.eyebrow}>{copy.forecast}</p>
          <p className={fa.why}>{row.summary}</p>
          {row.intent && (
            <blockquote lang="ko" className={fa.intentQuote}>
              <strong>{copy.original}</strong> {row.intent}
            </blockquote>
          )}
          <ul className={fa.fchanges}>
            {row.changes.map((change) => (
              <li key={change.target}>
                <span
                  className={`${pn.toneText} text-[11px] leading-5`}
                  data-tone={change.changeType}
                  aria-label={copy[change.changeType]}
                  title={copy[change.changeType]}
                >
                  {TONE_MARK[change.changeType]}
                </span>
                <span lang="ko" className="min-w-0">
                  {change.target}
                </span>
                {change.valueSummary ? (
                  <span className={fa.fchangeValue}>{change.valueSummary}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <section className={fa.fcardMetrics}>
          {actual ? (
            <>
              <div className={`${fa.metricRow} ${fa.metricHead}`} data-compact="">
                <span />
                <span>13.2</span>
                <span>13.3</span>
              </div>
              {metrics.map(([label, metric]) => {
                const suffix = metric === "averageRP" ? "" : "%";
                const unit = metric === "averageRP" ? "" : "%p";
                const d = actual[metric] - row.prev[metric];
                return (
                  <div key={metric} className={fa.metricRow} data-compact="">
                    <span className={fa.metricLabel}>{copy[label]}</span>
                    <span className={fa.metricBefore}>
                      {row.prev[metric].toFixed(2)}
                      {suffix}
                    </span>
                    <span className={fa.metricCurrent}>
                      <span className={fa.metricAfter}>
                        {actual[metric].toFixed(2)}
                        {suffix}
                      </span>
                      <span
                        className={`${fa.vsExpected} ${deltaClass(d)}`}
                        title={copy.actualDelta}
                      >
                        {signed.format(d)}
                        {unit}
                      </span>
                    </span>
                  </div>
                );
              })}
            </>
          ) : (
            <>
              <div className={`${fa.metricRow} ${fa.metricHead}`}>
                <span />
                <span>13.2 {copy.previous}</span>
                <span>13.3 {copy.expectedMetrics}</span>
                <span>{copy.expectedDelta}</span>
              </div>
              {metrics.map(([label, metric, delta]) => {
                const suffix = metric === "averageRP" ? "" : "%";
                const isPick = metric === "pickRate";
                const d = isPick ? null : row.delta[delta];
                return (
                  <div key={metric} className={fa.metricRow}>
                    <span className={fa.metricLabel}>{copy[label]}</span>
                    <span className={fa.metricBefore}>
                      {row.prev[metric].toFixed(2)}
                      {suffix}
                    </span>
                    <span className={fa.metricAfter}>
                      {isPick ? "—" : `${row.expected[metric].toFixed(2)}${suffix}`}
                    </span>
                    <span className={d === null ? fa.deltaFlat : deltaClass(d)}>
                      {d === null
                        ? "—"
                        : `${signed.format(d)}${metric === "averageRP" ? "" : "%p"}`}
                    </span>
                  </div>
                );
              })}
            </>
          )}
          <details className={fa.factors}>
            <summary>{copy.factors}</summary>
            <div className={fa.factorGrid}>
              {(
                [
                  [copy.tier, row.factorGroups.meta, ""],
                  [copy.win, row.factorGroups.win, "%p"],
                  [copy.rp, row.factorGroups.rp, ""],
                ] as const
              ).map(([groupLabel, list, unit]) => (
                <div key={groupLabel} className="min-w-0">
                  <p className={fa.eyebrow}>{groupLabel}</p>
                  <ul>
                    {list.map((factor, idx) => (
                      <li key={`${factor.label}-${idx}`}>
                        <span title={factor.label}>{factor.label}</span>
                        <span className={`${pn.num} ${deltaClass(factor.contribution)}`}>
                          {signed.format(factor.contribution)}
                          {unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </details>
        </section>
      </div>
    </article>
  );
}

export function ForecastBrowser({
  rows,
  copy,
  locale,
  actuals = null,
}: {
  rows: ForecastRow[];
  copy: ForecastCopy;
  indirectNames?: string[];
  locale: RouteLocale;
  actuals?: Record<string, ObservedTier> | null;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [sort, setSort] = useState<Sort>("patchOrder");
  const [query, setQuery] = useState("");
  const normalize = (text: string) => text.toLocaleLowerCase(locale).replace(/\s+/g, "");
  const search = normalize(query);
  const visible = rows
    .filter(
      (row) =>
        matches(row, filter) &&
        (roleFilter === "all" || row.roles.includes(roleFilter as CharacterRole)) &&
        normalize(row.name + row.weapon).includes(search)
    )
    .sort(
      (a, b) =>
        sortValue(b, sort) - sortValue(a, sort) || b.expected.metaScore - a.expected.metaScore
    );
  return (
    <section className="grid min-w-0 gap-3" aria-label={copy.results}>
      <div className={fa.toolbar}>
        <div role="group" aria-label={copy.results} className={fa.inlineSegment}>
          {filters.map((key) => (
            <button
              key={key}
              type="button"
              data-tone={key === "all" ? undefined : key}
              aria-pressed={key === filter}
              onClick={() => setFilter(key)}
            >
              {copy[key]}
            </button>
          ))}
        </div>
        <span className={fa.toolbarDivider} aria-hidden="true" />
        <div role="group" aria-label={copy.roles.all} className={fa.roleChips}>
          {roleFilters.map((role) => (
            <button
              key={role}
              type="button"
              aria-pressed={role === roleFilter}
              onClick={() => setRoleFilter(role)}
            >
              {copy.roles[role]}
            </button>
          ))}
        </div>
        <div className={fa.toolbarRight}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.search}
            aria-label={copy.search}
            className={fa.toolbarInput}
          />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            aria-label={copy.sort}
            className={fa.toolbarSelect}
          >
            {sorts.map((key) => (
              <option key={key} value={key}>
                {copy[key]}
              </option>
            ))}
          </select>
          <span role="status" className={fa.resultCount}>
            {copy.results} · {visible.length}
          </span>
        </div>
      </div>

      <div className={fa.cardList}>
        {visible.map((row) => (
          <ForecastCard
            key={row.key}
            row={row}
            copy={copy}
            locale={locale}
            actual={actuals?.[`${row.characterNum}:${row.bestWeapon}`]}
          />
        ))}
        {visible.length === 0 ? (
          <div className={pn.empty}>
            <p>{copy.empty}</p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
                setRoleFilter("all");
              }}
            >
              {copy.reset}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
