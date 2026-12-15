import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getCharacterMiniWebpUrl } from "@/features/character/lib/characterMap";
import {
  type ForecastRow,
  getForecastAnalysis,
  getForecastCopy,
} from "@/features/patches/lib/forecastAnalysis";
import { FORECAST_PATCH_VERSION } from "@/features/patches/lib/publicPatchVersion";
import {
  getObservedForecastTiers,
  type ObservedTier,
} from "@/features/patches/lib/server/observedForecastTiers";
import { TierBadge } from "@/features/rankings/components/TierBadge";
import type { ActiveRouteLocale } from "@/i18n/routing";
import { localizeRoutePath } from "@/shared/lib/seoLocales";

const TIER_ORDER = "DCBAS";
type Verdict = "hit" | "range" | "miss";

function verdictOf(row: ForecastRow, actual: ObservedTier): Verdict {
  if (actual.tier === row.tierMid) return "hit";
  const value = TIER_ORDER.indexOf(actual.tier);
  const low = TIER_ORDER.indexOf(row.tierLow);
  const high = TIER_ORDER.indexOf(row.tierHigh);
  return value >= Math.min(low, high) && value <= Math.max(low, high) ? "range" : "miss";
}

const VERDICT_COLOR: Record<Verdict, string> = {
  hit: "var(--color-stat-up)",
  range: "var(--color-accent-foreground)",
  miss: "var(--color-stat-down)",
};

function rowKey(row: ForecastRow) {
  return `${row.characterNum}:${row.bestWeapon}`;
}

function selectFeaturedRows(rows: readonly ForecastRow[]): ForecastRow[] {
  const topBuffs = [...rows]
    .filter((row) => row.delta.deltaAverageRP > 0)
    .sort((a, b) => b.delta.deltaAverageRP - a.delta.deltaAverageRP)
    .slice(0, 2);
  const topNerf = [...rows]
    .filter((row) => row.delta.deltaAverageRP < 0)
    .sort((a, b) => a.delta.deltaAverageRP - b.delta.deltaAverageRP)
    .slice(0, 1);

  const combined = [...topBuffs, ...topNerf];
  if (combined.length >= 3) return combined;

  const picked = new Set(combined.map(rowKey));
  for (const row of rows) {
    if (combined.length >= 3) break;
    const key = rowKey(row);
    if (!picked.has(key)) {
      picked.add(key);
      combined.push(row);
    }
  }
  return combined;
}

export async function HomePatchAnalysisPreview({ locale }: { locale: ActiveRouteLocale }) {
  const [copy, observed] = await Promise.all([
    getForecastCopy(locale),
    getObservedForecastTiers(FORECAST_PATCH_VERSION),
  ]);
  const data = getForecastAnalysis(locale, copy);
  const actuals = observed?.tiers ?? null;
  const featured = selectFeaturedRows(data.rows);
  const href = localizeRoutePath(`/patch-analysis/${FORECAST_PATCH_VERSION}`, locale);
  const signed = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });

  const counts = { hit: 0, range: 0, miss: 0 };
  let measured = 0;
  if (actuals) {
    for (const row of data.rows) {
      const actual = actuals[rowKey(row)];
      if (!actual) continue;
      counts[verdictOf(row, actual)] += 1;
      measured += 1;
    }
  }

  const stats = [
    { label: copy.direct, value: data.direct, color: "var(--studio-ink)" },
    { label: copy.up, value: data.up, color: "var(--color-stat-up)", mark: "▲" },
    { label: copy.down, value: data.down, color: "var(--color-stat-down)", mark: "▼" },
  ];

  return (
    <section
      className="home-forecast-preview flex min-w-0 flex-col gap-4"
      aria-labelledby="home-forecast-preview-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="home-forecast-preview-title">
            {FORECAST_PATCH_VERSION} {copy.forecast}
          </h2>
          <p className="m-0 text-sm text-[var(--studio-muted)]">13.2 → {FORECAST_PATCH_VERSION}</p>
        </div>
        <Link
          className="home-forecast-preview__cta inline-flex items-center gap-1 text-sm font-semibold"
          href={href}
        >
          {copy.forecast} <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>

      <div className="grid overflow-hidden rounded-2xl border border-[var(--studio-rule)] bg-[var(--studio-surface)] sm:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.6fr)]">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="flex flex-col gap-1 border-b border-[var(--studio-rule)] px-4 py-3 sm:border-r sm:border-b-0"
          >
            <span className="text-xs text-[var(--studio-muted)]">{stat.label}</span>
            <span
              className="font-mono text-xl font-bold leading-6 tabular-nums"
              style={{ color: stat.color }}
            >
              {stat.mark ? <span className="mr-1 text-sm">{stat.mark}</span> : null}
              {stat.value}
            </span>
          </div>
        ))}
        {actuals && measured > 0 ? (
          <div className="flex flex-col justify-center gap-2 px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs text-[var(--studio-muted)]">{copy.verifyTitle}</span>
              <span className="font-mono text-sm font-bold tabular-nums">
                {counts.hit + counts.range}/{measured}
              </span>
            </div>
            <div
              className="flex h-2 overflow-hidden rounded-full bg-[var(--studio-raised)]"
              aria-hidden
            >
              {(["hit", "range", "miss"] as const).map((verdict) => (
                <span
                  key={verdict}
                  style={{
                    width: `${(counts[verdict] / measured) * 100}%`,
                    background: VERDICT_COLOR[verdict],
                  }}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
              {(["hit", "range", "miss"] as const).map((verdict) => (
                <span key={verdict} style={{ color: VERDICT_COLOR[verdict] }}>
                  {copy.verdict[verdict]} {counts[verdict]}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center px-4 py-3 text-sm text-[var(--studio-muted)]">
            {copy.basis}
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {featured.map((row) => {
          const actual = actuals?.[rowKey(row)];
          const verdict = actual ? verdictOf(row, actual) : null;
          const metrics = [
            { label: copy.win, metric: "winRate" as const, unit: "%", deltaUnit: "%p" },
            { label: copy.rp, metric: "averageRP" as const, unit: "", deltaUnit: "" },
          ];

          return (
            <Link
              key={rowKey(row)}
              href={`${href}#forecast-${row.key}`}
              className="group flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--studio-rule)] bg-[var(--studio-surface)] p-4 transition-colors hover:border-[var(--studio-rule-strong)]"
            >
              <div className="flex items-center gap-3">
                <Image
                  src={getCharacterMiniWebpUrl(row.characterNum)}
                  alt=""
                  width={32}
                  height={32}
                  className="h-8 w-8 shrink-0 rounded-[8px] bg-[var(--studio-raised)] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm leading-[18px] font-semibold text-[var(--studio-ink)]">
                    {row.name}
                  </p>
                  <p className="truncate text-[11px] leading-[14px] text-[var(--studio-muted)]">{row.weapon}</p>
                </div>
                {verdict ? (
                  <span
                    className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      color: VERDICT_COLOR[verdict],
                      background: `color-mix(in srgb, ${VERDICT_COLOR[verdict]} 12%, transparent)`,
                    }}
                  >
                    {copy.verdict[verdict]}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2 text-xs text-[var(--studio-muted)]">
                <span className="flex items-center gap-2">
                  13.2 <TierBadge tier={row.prev.tier} format="full" />
                </span>
                <span aria-hidden>→</span>
                <span className="flex items-center gap-2">
                  {actual ? copy.actualTier : `${FORECAST_PATCH_VERSION} ${copy.tier}`}
                  <TierBadge tier={actual ? actual.tier : row.tierMid} format="full" />
                </span>
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--studio-rule-soft)] pt-3">
                {metrics.map(({ label, metric, unit, deltaUnit }) => {
                  const value = actual ? actual[metric] : row.expected[metric];
                  const delta = value - row.prev[metric];
                  return (
                    <div key={metric} className="flex items-baseline gap-1">
                      <span className="text-xs text-[var(--studio-muted)]">{label}</span>
                      <span className="font-mono text-[13px] font-bold tabular-nums">
                        {value.toFixed(2)}
                        {unit}
                      </span>
                      <span
                        className="font-mono text-[11px] tabular-nums"
                        style={{
                          color:
                            delta > 0
                              ? "var(--color-stat-up)"
                              : delta < 0
                                ? "var(--color-stat-down)"
                                : "var(--studio-muted)",
                        }}
                      >
                        {signed.format(delta)}
                        {deltaUnit}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
