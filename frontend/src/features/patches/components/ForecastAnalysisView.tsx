import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { getForecastAnalysis, getForecastCopy } from "@/features/patches/lib/forecastAnalysis";
import { getPatchAnalysisVersions } from "@/features/patches/lib/patchAnalysis";
import { isPatchPageLocale, type RouteLocale } from "@/i18n/routing";
import { localizeRoutePath } from "@/shared/lib/seoLocales";
import { ForecastBrowser } from "./ForecastBrowser";
import { IndirectSystemsSection } from "./IndirectSystemsSection";

export async function ForecastAnalysisView({ locale }: { locale: RouteLocale }) {
  const copy = await getForecastCopy(locale);
  const data = getForecastAnalysis(locale, copy);
  return (
    <div className="page-shell grid min-w-0 gap-4">
      <header className="dashboard-panel px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="dashboard-kicker">13.2 DIAMOND+ → 13.3</span>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{copy.title}</h1>
            </div>
            <p className="mt-1.5 text-xs text-[var(--color-muted-foreground)] sm:text-sm">
              {copy.intro}
            </p>
          </div>
          <Link
            className="dashboard-tab min-h-9 shrink-0 px-3 py-1.5 text-xs font-semibold"
            href={localizeRoutePath("/patches/13.3", locale)}
          >
            {copy.notes} <ArrowRight size={14} aria-hidden />
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-3">
          <dl className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
            {(
              [
                [copy.training, data.training, "text-[var(--color-foreground)]"],
                [copy.direct, data.direct, "text-[var(--color-foreground)]"],
                [copy.up, data.up, "text-emerald-400"],
                [copy.down, data.down, "text-rose-400"],
              ] as const
            ).map(([label, value, tone]) => (
              <div
                key={label}
                className="flex items-baseline gap-2 rounded-md border border-[var(--color-border)]/60 bg-[var(--color-surface-2)]/40 px-2.5 py-1.5 text-xs"
              >
                <dt className="text-[var(--color-muted-foreground)]">{label}</dt>
                <dd className={`text-sm font-bold tabular-nums ${tone}`}>
                  {value.toLocaleString(locale)}
                </dd>
              </div>
            ))}
          </dl>
          <nav className="flex flex-wrap gap-1.5" aria-label={copy.forecast}>
            {getPatchAnalysisVersions().map((version) => (
              <Link
                key={version}
                className="dashboard-tab min-h-8 px-2.5 py-1 text-xs"
                data-active={version === "13.3" || undefined}
                aria-current={version === "13.3" ? "page" : undefined}
                href={localizeRoutePath(
                  `/patch-analysis/${version}`,
                  isPatchPageLocale(locale, version) ? locale : "en"
                )}
              >
                {version}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <IndirectSystemsSection
        copy={copy}
        groups={data.indirectGroups}
        totalCount={data.indirectNames.length}
      />

      <ForecastBrowser copy={copy} rows={data.rows} locale={locale} />
    </div>
  );
}
