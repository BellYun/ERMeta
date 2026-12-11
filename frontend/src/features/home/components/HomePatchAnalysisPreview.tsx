import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  buildFallbackMap,
  getCharacterMiniWebpUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { resolveWeaponName } from "@/features/character/lib/weaponMap";
import type { RisingPickData } from "@/features/home/lib/homeMetaShared";
import { LANGUAGE_BY_ROUTE_LOCALE, type ActiveRouteLocale } from "@/i18n/routing";
import { localizeRoutePath } from "@/shared/lib/seoLocales";
import { loadL10nSeed } from "@/shared/lib/serverL10n";

export async function HomePatchAnalysisPreview({
  locale,
  patch,
  previousPatch,
  picks,
}: {
  locale: ActiveRouteLocale;
  patch: string;
  previousPatch: string | null;
  picks: RisingPickData[];
}) {
  const t = await getTranslations({ locale });
  const names = new Map(Object.entries(loadL10nSeed(LANGUAGE_BY_ROUTE_LOCALE[locale]) ?? {}));
  const fallback = buildFallbackMap();
  const href = localizeRoutePath(`/patch-analysis/${patch}`, locale);
  const signed = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });

  return (
    <section className="home-forecast-preview" aria-labelledby="home-forecast-preview-title">
      <div className="patch-home__section-heading">
        <div>
          <h2 id="home-forecast-preview-title">{t("patchHome.title")}</h2>
          {previousPatch && (
            <p>
              {t("patchHome.forecastPerformanceBasis", { previous: previousPatch, current: patch })}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        {picks.slice(0, 3).map((row) => (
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
                    {resolveCharacterName(row.characterNum, names, fallback)}
                  </p>
                  <p className="truncate text-xs text-[var(--color-muted-foreground)]">
                    {resolveWeaponName(row.bestWeapon, names)}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-[var(--color-border)]/70 pt-2.5 text-xs">
              <div>
                <span className="text-[var(--color-muted-foreground)]">
                  {t("patchHome.winRate")}
                </span>
                <div className="mt-0.5 flex items-baseline gap-1 font-semibold tabular-nums">
                  <span>{row.winRate.toFixed(2)}%</span>
                  <span
                    className={`text-[11px] ${row.winRateDelta >= 0 ? "text-[var(--color-stat-up)]" : "text-[var(--color-stat-down)]"}`}
                  >
                    ({signed.format(row.winRateDelta)}%p)
                  </span>
                </div>
              </div>
              <div>
                <span className="text-[var(--color-muted-foreground)]">{t("patchHome.rp")}</span>
                <div className="mt-0.5 flex items-baseline gap-1 font-semibold tabular-nums">
                  <span>{row.averageRP.toFixed(2)}</span>
                  <span
                    className={`text-[11px] ${row.averageRPDelta >= 0 ? "text-[var(--color-stat-up)]" : "text-[var(--color-stat-down)]"}`}
                  >
                    ({signed.format(row.averageRPDelta)})
                  </span>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>

      <Link className="home-forecast-preview__cta" href={href}>
        {t("navigation.patchAnalysisNav")} <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
