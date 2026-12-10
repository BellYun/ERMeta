"use client";

import Image from "next/image";
import { useState } from "react";
import { type CharacterRole, getCharacterMiniWebpUrl } from "@/features/character/lib/characterMap";
import { ChangeTypeBadgeStatic } from "@/features/patches/components/ChangeTypeBadgeStatic";
import type { ForecastCopy, ForecastRow } from "@/features/patches/lib/forecastAnalysis";
import { TIER_DISPLAY_NAMES, TierBadge } from "@/features/rankings/components/TierBadge";
import type { RouteLocale } from "@/i18n/routing";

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

function deltaTone(value: number) {
  if (value > 0.005) return "text-emerald-400";
  if (value < -0.005) return "text-rose-400";
  return "text-[var(--color-muted-foreground)]";
}

function movementAccent(movement: number) {
  if (movement > 0) return "border-s-2 border-s-emerald-400/80";
  if (movement < 0) return "border-s-2 border-s-rose-400/80";
  return "";
}

function ForecastCard({
  row,
  copy,
  locale,
}: {
  row: ForecastRow;
  copy: ForecastCopy;
  locale: RouteLocale;
}) {
  const signed = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });
  return (
    <article className={`dashboard-panel min-w-0 p-4 ${movementAccent(row.movement)}`}>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,12.5rem)_minmax(0,21.5rem)_minmax(0,1fr)]">
        <div className="flex items-center gap-3 lg:flex-col lg:items-start lg:gap-2.5">
          <div className="flex items-center gap-2.5">
            <Image
              src={getCharacterMiniWebpUrl(row.characterNum)}
              alt=""
              width={40}
              height={40}
              className="shrink-0 rounded-md bg-[var(--color-surface-2)]"
            />
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold leading-tight">
                {row.name}{" "}
                <span className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  {row.weapon}
                </span>
              </h2>
              <p className="mt-0.5 text-[11px] tabular-nums text-[var(--color-muted-foreground)]">
                13.2 {row.prev.totalGames.toLocaleString(locale)} {copy.games}
              </p>
            </div>
          </div>
          <div
            className="ml-auto flex flex-col items-end gap-1 lg:ml-0 lg:items-start"
            aria-label={copy.tier}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
              {copy.tier}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <TierBadge tier={row.prev.tier} format="full" />
              <span className="text-xs text-[var(--color-muted-foreground)]">→</span>
              <TierBadge tier={row.tierMid} format="full" />
              <span className="ml-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                ({TIER_DISPLAY_NAMES[row.tierLow] ?? row.tierLow}~
                {TIER_DISPLAY_NAMES[row.tierHigh] ?? row.tierHigh})
              </span>
            </div>
          </div>
        </div>

        <section className="rounded-lg border border-[var(--color-border)]/70 bg-[var(--color-surface-2)]/35 px-3 py-2.5 text-xs">
          <div className="mb-2 grid grid-cols-[minmax(4.75rem,1fr)_auto_auto] items-center gap-x-2 border-b border-[var(--color-border)]/50 pb-1.5 text-[10px] font-semibold">
            <span className="text-[var(--color-muted-foreground)]">13.2 {copy.previous}</span>
            <span className="text-right text-[var(--color-accent)]">
              → 13.3 {copy.expectedMetrics}
            </span>
            <span className="min-w-[4.25rem] text-right text-[var(--color-muted-foreground)]">
              {copy.expectedDelta}
            </span>
          </div>
          <dl className="grid gap-1.5 tabular-nums">
            {metrics.map(([label, metric, delta]) => {
              const suffix = metric === "averageRP" ? "" : "%";
              const deltaSuffix = metric === "averageRP" ? "" : "%p";
              const d = row.delta[delta];
              if (metric === "pickRate") {
                return (
                  <div
                    key={metric}
                    className="grid grid-cols-[minmax(4.75rem,1fr)_auto_auto] items-center gap-x-2 whitespace-nowrap"
                  >
                    <dt className="truncate text-[11px] font-medium text-[var(--color-muted-foreground)]">
                      {copy[label]}
                    </dt>
                    <dd className="text-right text-[var(--color-muted-foreground)]">
                      {row.prev[metric].toFixed(2)}%
                    </dd>
                    <dd className="min-w-[4.25rem] text-right text-[11px] text-[var(--color-muted-foreground)]">
                      —
                    </dd>
                  </div>
                );
              }
              return (
                <div
                  key={metric}
                  className="grid grid-cols-[minmax(4.75rem,1fr)_auto_auto] items-center gap-x-2 whitespace-nowrap"
                >
                  <dt className="truncate text-[11px] font-medium text-[var(--color-muted-foreground)]">
                    {copy[label]}
                  </dt>
                  <dd className="flex items-center justify-end gap-1.5">
                    <span className="text-[var(--color-muted-foreground)]">
                      {row.prev[metric].toFixed(2)}
                      {suffix}
                    </span>
                    <span className="text-[10px] text-[var(--color-muted-foreground)]">→</span>
                    <span className="font-semibold text-[var(--color-foreground)]">
                      {row.expected[metric].toFixed(2)}
                      {suffix}
                    </span>
                  </dd>
                  <dd
                    className={`min-w-[4.25rem] rounded bg-[var(--color-surface)]/80 px-1.5 py-0.5 text-right text-[11px] font-semibold ${deltaTone(d)}`}
                  >
                    {signed.format(d)}
                    {deltaSuffix}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>

        <section className="min-w-0 text-xs">
          {row.intent && (
            <div>
              <p className="mb-1 text-[10px] font-semibold text-[var(--color-muted-foreground)]">
                {copy.original}
              </p>
              <blockquote
                lang="ko"
                className="border-s-2 border-[var(--color-accent)] ps-2.5 text-xs leading-5 text-[var(--color-muted-foreground)]"
              >
                {row.intent}
              </blockquote>
            </div>
          )}
          <ul className="mt-2.5 space-y-1">
            {row.changes.map((change) => (
              <li key={change.target} className="flex items-start gap-1.5 text-xs leading-5">
                <ChangeTypeBadgeStatic type={change.changeType} label={copy[change.changeType]} />
                <span lang="ko" className="min-w-0">
                  <span className="text-[var(--color-muted-foreground)]">{change.target}</span>{" "}
                  <strong className="font-semibold tabular-nums">{change.valueSummary}</strong>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-3 grid gap-3 border-t border-[var(--color-border)] pt-3 text-[11px] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="rounded-lg border border-[var(--color-border)]/50 bg-[var(--color-surface-2)]/30 px-3 py-2.5">
          <p className="mb-1 text-[10px] font-semibold text-[var(--color-accent)]">
            {copy.forecast}
          </p>
          <p className="text-xs leading-5 text-[var(--color-foreground)]">{row.summary}</p>
        </div>

        <div className="rounded-lg border border-[var(--color-border)]/50 bg-[var(--color-surface-2)]/30 px-3 py-2.5">
          <h3 className="mb-1.5 text-[10px] font-semibold text-[var(--color-muted-foreground)]">
            {copy.factors}
          </h3>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {(
              [
                [copy.tier, row.factorGroups.meta, ""],
                [copy.win, row.factorGroups.win, "%p"],
                [copy.rp, row.factorGroups.rp, ""],
              ] as const
            ).map(([groupLabel, list, unit]) => (
              <div key={groupLabel} className="min-w-0">
                <p className="mb-0.5 text-[10px] font-semibold text-[var(--color-muted-foreground)]">
                  {groupLabel}
                </p>
                <ul className="space-y-0.5">
                  {list.map((factor, idx) => (
                    <li
                      key={`${factor.label}-${idx}`}
                      className="flex items-center justify-between gap-1.5"
                    >
                      <span
                        className="truncate text-[var(--color-muted-foreground)]"
                        title={factor.label}
                      >
                        {factor.label}
                      </span>
                      <span
                        className={`shrink-0 tabular-nums font-semibold ${deltaTone(factor.contribution)}`}
                      >
                        {signed.format(factor.contribution)}
                        {unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>
    </article>
  );
}

export function ForecastBrowser({
  rows,
  copy,
  locale,
}: {
  rows: ForecastRow[];
  copy: ForecastCopy;
  indirectNames?: string[];
  locale: RouteLocale;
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
  const control =
    "min-h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-xs";
  return (
    <section className="grid min-w-0 gap-3" aria-label={copy.results}>
      <div className="dashboard-panel sticky top-2 z-10 grid gap-2 px-3.5 py-2.5 shadow-sm backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label={copy.results} className="flex flex-wrap gap-1.5">
              {filters.map((key) => (
                <button
                  key={key}
                  type="button"
                  className="dashboard-tab min-h-9 px-3 py-1 text-xs"
                  data-active={key === filter || undefined}
                  aria-pressed={key === filter}
                  onClick={() => setFilter(key)}
                >
                  {copy[key]}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.search}
              aria-label={copy.search}
              className={`${control} w-40 sm:w-48`}
            />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label={copy.sort}
              className={control}
            >
              {sorts.map((key) => (
                <option key={key} value={key}>
                  {copy[key]}
                </option>
              ))}
            </select>
          </div>

          <span
            role="status"
            className="text-xs font-semibold text-[var(--color-muted-foreground)]"
          >
            {copy.results} · {visible.length}
          </span>
        </div>

        <div
          role="group"
          aria-label={copy.roles.all}
          className="flex flex-wrap gap-1.5 border-t border-[var(--color-border)]/50 pt-2"
        >
          {roleFilters.map((role) => (
            <button
              key={role}
              type="button"
              className="dashboard-tab min-h-8 px-2.5 py-1 text-xs"
              data-active={role === roleFilter || undefined}
              aria-pressed={role === roleFilter}
              onClick={() => setRoleFilter(role)}
            >
              {copy.roles[role]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3">
        {visible.map((row) => (
          <ForecastCard key={row.key} row={row} copy={copy} locale={locale} />
        ))}
      </div>
      {!visible.length && <p className="dashboard-panel p-4 text-sm">{copy.empty}</p>}
    </section>
  );
}
