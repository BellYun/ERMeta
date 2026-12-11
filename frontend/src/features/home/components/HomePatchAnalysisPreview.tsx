import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getCharacterMiniWebpUrl } from "@/features/character/lib/characterMap";
import {
  type ForecastRow,
  getForecastAnalysis,
  getForecastCopy,
} from "@/features/patches/lib/forecastAnalysis";
import { TierBadge } from "@/features/rankings/components/TierBadge";
import type { ActiveRouteLocale } from "@/i18n/routing";
import { localizeRoutePath } from "@/shared/lib/seoLocales";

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

  const picked = new Set(combined.map((row) => `${row.characterNum}:${row.bestWeapon}`));
  for (const row of rows) {
    if (combined.length >= 3) break;
    const key = `${row.characterNum}:${row.bestWeapon}`;
    if (!picked.has(key)) {
      picked.add(key);
      combined.push(row);
    }
  }
  return combined;
}

export async function HomePatchAnalysisPreview({ locale }: { locale: ActiveRouteLocale }) {
  const copy = await getForecastCopy(locale);
  const data = getForecastAnalysis(locale, copy);
  const featured = selectFeaturedRows(data.rows);
  const href = localizeRoutePath("/patch-analysis/13.3", locale);
  const signed = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });

  return (
    <section className="home-forecast-preview" aria-labelledby="home-forecast-preview-title">
      <div className="patch-home__section-heading">
        <div>
          <h2 id="home-forecast-preview-title">{copy.title}</h2>
          <p>
            13.2 → 13.3 · {copy.direct} {data.direct} · {copy.up} {data.up} / {copy.down}{" "}
            {data.down}
          </p>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        {featured.map((row) => {
          const isUp = row.delta.deltaAverageRP >= 0;
          const deltaTone = isUp ? "text-[var(--color-stat-up)]" : "text-[var(--color-stat-down)]";

          return (
            <Link
              key={`${row.characterNum}:${row.bestWeapon}`}
              href={href}
              className="group flex min-w-0 flex-col justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 transition-colors hover:border-[var(--color-accent)]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Image
                    src={getCharacterMiniWebpUrl(row.characterNum)}
                    alt=""
                    width={36}
                    height={36}
                    className="h-9 w-9 shrink-0 rounded-md bg-[var(--color-surface-2)] object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--color-foreground)]">
                      {row.name}
                    </p>
                    <p className="truncate text-xs text-[var(--color-muted-foreground)]">
                      {row.weapon}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <TierBadge
                    tier={row.prev.tier}
                    format="full"
                    className="h-6 px-1.5 text-[11px]"
                  />
                  <span className="text-xs text-[var(--color-muted-foreground)]" aria-hidden>
                    →
                  </span>
                  <TierBadge tier={row.tierMid} format="full" className="h-6 px-1.5 text-[11px]" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-[var(--color-border)]/70 pt-2.5 text-xs">
                <div>
                  <span className="text-[var(--color-muted-foreground)]">{copy.win}</span>
                  <div className="mt-0.5 flex items-baseline gap-1 font-semibold tabular-nums">
                    <span>{row.expected.winRate.toFixed(2)}%</span>
                    <span className={`text-[11px] ${deltaTone}`}>
                      ({signed.format(row.delta.deltaWinRate)}%p)
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-[var(--color-muted-foreground)]">{copy.rp}</span>
                  <div className="mt-0.5 flex items-baseline gap-1 font-semibold tabular-nums">
                    <span>{row.expected.averageRP.toFixed(2)}</span>
                    <span className={`text-[11px] ${deltaTone}`}>
                      ({signed.format(row.delta.deltaAverageRP)})
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      <Link className="home-forecast-preview__cta" href={href}>
        {copy.title} ({data.direct}) <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
