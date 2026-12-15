/* Home · "내 실험체 이번 패치 성적"
 * Shown only when the player registered a pool. Layout: one-line verdict → this patch's top pick → comparison list.
 * Styles live in HomePersonalizedPerformance.module.css and read the tokens scoped on the home page.
 */
"use client";

import { ArrowRight, Settings2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import * as React from "react";
import {
  buildFallbackMap,
  getCharacterMiniWebpUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { getWeaponGroupImageUrl, resolveWeaponName } from "@/features/character/lib/weaponMap";
import type { HomeMetaStats } from "@/features/home/lib/homeMetaShared";
import {
  buildHomePersonalizedPerformances,
  type HomePersonalizedPerformance,
} from "@/features/home/lib/homePersonalization";
import { TIER_DISPLAY_NAMES, TierBadge } from "@/features/rankings/components/TierBadge";
import { useFocusCharWeapons } from "@/features/synergy/hooks/useFocusCharWeapons";
import { analytics } from "@/shared/lib/analytics";
import { cn } from "@/shared/lib/utils";
import { useL10n } from "@/shared/providers/L10nProvider";
import { WeaponIcon } from "@/shared/ui/WeaponIcon";
import styles from "./HomePersonalizedPerformance.module.css";

const fallbackMap = buildFallbackMap();
const TIER_LEVELS = [1, 2, 3, 4, 5] as const;

type Trend = "up" | "down" | "flat" | "pending";

function hasSample(performance: HomePersonalizedPerformance) {
  return performance.currentGames > 0 && performance.currentTier !== null;
}

function getTrend(performance: HomePersonalizedPerformance): Trend {
  if (!hasSample(performance)) return "pending";
  const delta = performance.averageRPDelta;
  if (delta === null || Math.abs(delta) < 0.05) return "flat";
  return delta > 0 ? "up" : "down";
}

function tierLevel(tier: string | null): number | null {
  if (!tier) return null;
  const level = Number((TIER_DISPLAY_NAMES[tier] ?? "").replace("티어", ""));
  return Number.isFinite(level) && level > 0 ? level : null;
}

function Delta({
  value,
  suffix,
  className,
}: {
  value: number | null;
  suffix: (formatted: string) => string;
  className?: string;
}) {
  const format = useFormatter();
  if (value === null) {
    return <span className={cn(styles.delta, className)}>—</span>;
  }
  const direction = value > 0.04 ? "up" : value < -0.04 ? "down" : "flat";
  const formatted = format.number(Math.abs(value), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return (
    <span className={cn(styles.delta, className)} data-direction={direction}>
      {direction === "up" ? "▲ " : direction === "down" ? "▼ " : ""}
      {suffix(formatted)}
    </span>
  );
}

function usePerformanceLabels(performance: HomePersonalizedPerformance) {
  const t = useTranslations("patchHome.personalization");
  const { l10n } = useL10n();
  const name = resolveCharacterName(performance.charCode, l10n, fallbackMap);
  const weaponName =
    performance.weaponCode > 0 ? resolveWeaponName(performance.weaponCode, l10n) : t("allWeapons");
  return { name, weaponName };
}

function trackClick(performance: HomePersonalizedPerformance, patch: string) {
  analytics.homePersonalizedCardClicked({
    characterCode: performance.charCode,
    weaponCode: performance.weaponCode,
    patch,
    currentTier: performance.currentTier,
    sampleState: hasSample(performance) ? "ready" : "collecting",
  });
}

function Portrait({ performance, size }: { performance: HomePersonalizedPerformance; size: number }) {
  const weaponIconUrl = getWeaponGroupImageUrl(performance.weaponCode);
  return (
    <span className={styles.portrait} style={{ width: size, height: size }}>
      <span className={styles.portraitImage}>
        <Image
          src={getCharacterMiniWebpUrl(performance.charCode)}
          alt=""
          fill
          className="object-cover"
          sizes={`${size}px`}
        />
      </span>
      {weaponIconUrl ? (
        <span className="weapon-icon-backdrop absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full border shadow-sm">
          <WeaponIcon src={weaponIconUrl} size={14} />
        </span>
      ) : null}
    </span>
  );
}

function TopPickCard({
  locale,
  patch,
  previousPatch,
  performance,
}: {
  locale: string;
  patch: string;
  previousPatch: string | null;
  performance: HomePersonalizedPerformance;
}) {
  const t = useTranslations("patchHome.personalization");
  const format = useFormatter();
  const { name, weaponName } = usePerformanceLabels(performance);
  const href = `/${locale}/character/${performance.charCode}?weapon=${performance.weaponCode}`;
  const current = tierLevel(performance.currentTier);
  const previous = tierLevel(performance.previousTier);

  return (
    <Link
      href={href}
      className={styles.topPick}
      aria-label={t("openAnalysis", { name, weapon: weaponName })}
      data-testid="home-personalized-card"
      onClick={() => trackClick(performance, patch)}
    >
      <div className={styles.topPickBar}>
        <span className={styles.topPickBadge}>{t("topPick")}</span>
        <span className={styles.mono}>
          {t("games", { count: format.number(performance.currentGames) })}
        </span>
      </div>

      <div className={styles.topPickIdentity}>
        <Portrait performance={performance} size={72} />
        <span className={styles.topPickName}>
          <strong>{name}</strong>
          <span>{weaponName}</span>
        </span>
      </div>

      {current ? (
        <div className={styles.tierTrack}>
          <span className={styles.tierTrackLabel}>
            {previous && previous !== current
              ? t("tierMove", { from: previous, to: current })
              : t("tierNow", { tier: current })}
          </span>
          <ol className={styles.tierSteps}>
            {TIER_LEVELS.map((level) => (
              <li
                key={level}
                data-state={
                  level === current ? "current" : level === previous ? "previous" : undefined
                }
              >
                {level}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <dl className={styles.topPickMetrics}>
        <div>
          <dt>{t("averageRp")}</dt>
          <dd>
            <strong>
              {format.number(performance.averageRP ?? 0, {
                maximumFractionDigits: 1,
                signDisplay: "exceptZero",
              })}
            </strong>
            <Delta
              value={performance.averageRPDelta}
              suffix={(value) => t("rpChange", { value })}
            />
          </dd>
        </div>
        <div>
          <dt>{t("winRate")}</dt>
          <dd>
            <strong>
              {format.number(performance.winRate ?? 0, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}
              %
            </strong>
            <Delta
              value={performance.winRateDelta}
              suffix={(value) => t("winRateChange", { value })}
            />
          </dd>
        </div>
      </dl>

      <span className={styles.topPickFooter}>
        {t("openAnalysis", { name, weapon: weaponName })}
        <ArrowRight size={16} aria-hidden="true" />
      </span>
      <span className="sr-only">
        {previousPatch ? t("comparison", { patch: previousPatch }) : t("noComparison")}
      </span>
    </Link>
  );
}

function CompareRow({
  locale,
  patch,
  performance,
  maxDelta,
}: {
  locale: string;
  patch: string;
  performance: HomePersonalizedPerformance;
  maxDelta: number;
}) {
  const t = useTranslations("patchHome.personalization");
  const format = useFormatter();
  const { name, weaponName } = usePerformanceLabels(performance);
  const href = `/${locale}/character/${performance.charCode}?weapon=${performance.weaponCode}`;
  const ready = hasSample(performance);
  const delta = performance.averageRPDelta ?? 0;
  const barWidth = maxDelta > 0 ? `${Math.min(100, (Math.abs(delta) / maxDelta) * 100)}%` : "0%";

  return (
    <li>
      <Link
        href={href}
        className={styles.row}
        aria-label={t("openAnalysis", { name, weapon: weaponName })}
        data-testid="home-personalized-card"
        onClick={() => trackClick(performance, patch)}
      >
        <span className={styles.rowIdentity}>
          <Portrait performance={performance} size={44} />
          <span>
            <strong>{name}</strong>
            <span>
              {weaponName}
              {ready ? ` · ${t("games", { count: format.number(performance.currentGames) })}` : ""}
            </span>
          </span>
        </span>

        {ready ? (
          <>
            <span className={styles.rowTier}>
              {performance.previousTier && performance.previousTier !== performance.currentTier ? (
                <>
                  <TierBadge tier={performance.previousTier} format="number" />
                  <span aria-hidden="true">→</span>
                </>
              ) : null}
              <TierBadge tier={performance.currentTier!} format="number" />
            </span>
            <span className={styles.diverging} aria-hidden="true">
              <span className={styles.divergingHalf} data-side="down">
                {delta < 0 ? <span style={{ width: barWidth }} /> : null}
              </span>
              <span className={styles.divergingAxis} />
              <span className={styles.divergingHalf} data-side="up">
                {delta > 0 ? <span style={{ width: barWidth }} /> : null}
              </span>
            </span>
            <span className={styles.rowMetric}>
              <strong>
                {format.number(performance.averageRP ?? 0, {
                  maximumFractionDigits: 1,
                  signDisplay: "exceptZero",
                })}
              </strong>
              <Delta value={performance.averageRPDelta} suffix={(value) => value} />
            </span>
            <span className={styles.rowMetric}>
              <strong>
                {format.number(performance.winRate ?? 0, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
                %
              </strong>
              <Delta
                value={performance.winRateDelta}
                suffix={(value) => t("winRateChange", { value })}
              />
            </span>
          </>
        ) : (
          <span className={styles.rowPending} role="status">
            <strong>{t("collecting")}</strong>
            <span>{t("collectingBody")}</span>
          </span>
        )}
      </Link>
    </li>
  );
}

export function HomePersonalizedPerformance({
  locale,
  currentPatch,
  homeMetaStats,
}: {
  locale: string;
  currentPatch: string;
  homeMetaStats: HomeMetaStats;
}) {
  const t = useTranslations("patchHome.personalization");
  const [isClient, setIsClient] = React.useState(false);
  const { focusCharWeapons } = useFocusCharWeapons();
  const performances = React.useMemo(
    () => buildHomePersonalizedPerformances(homeMetaStats, focusCharWeapons),
    [focusCharWeapons, homeMetaStats]
  );
  const poolHref = `/${locale}/synergy-detail?focusPool=open#focus-weapon-pool`;

  React.useEffect(() => setIsClient(true), []);

  // Unregistered players (and the pre-hydration pass) see nothing on home.
  if (!isClient || focusCharWeapons.length === 0) {
    return null;
  }

  const counts = { up: 0, down: 0, flat: 0, pending: 0 } satisfies Record<Trend, number>;
  for (const performance of performances) counts[getTrend(performance)] += 1;

  // Top pick: the highest current average RP among entries that have this patch's sample.
  const topPick = performances
    .filter(hasSample)
    .reduce<HomePersonalizedPerformance | null>(
      (best, performance) =>
        !best || (performance.averageRP ?? -Infinity) > (best.averageRP ?? -Infinity)
          ? performance
          : best,
      null
    );
  const others = performances.filter((performance) => performance !== topPick);
  const maxDelta = Math.max(
    0,
    ...others.filter(hasSample).map((performance) => Math.abs(performance.averageRPDelta ?? 0))
  );
  const total = performances.length;
  const segments = (["up", "down", "flat", "pending"] as const).filter((key) => counts[key] > 0);

  return (
    <section
      className={styles.section}
      aria-labelledby="home-personalization-title"
      data-testid="home-personalization-ready"
    >
      <header className={styles.header}>
        <div className={styles.headline}>
          <p className={styles.kicker}>
            {t("kicker")} · {t("basis", { patch: currentPatch })}
            {homeMetaStats.previousPatch
              ? ` · ${t("comparison", { patch: homeMetaStats.previousPatch })}`
              : ""}
          </p>
          <h2 id="home-personalization-title">
            {homeMetaStats.previousPatch && counts.up > 0
              ? t.rich("headlineUp", {
                  total,
                  count: counts.up,
                  em: (chunks) => <span className={styles.headlineUp}>{chunks}</span>,
                })
              : homeMetaStats.previousPatch && counts.pending < total
                ? t("headlineNoUp", { total })
                : t("title")}
          </h2>
        </div>
        <div className={styles.headerSide}>
          {homeMetaStats.previousPatch ? (
            <div className={styles.summary}>
              <div className={styles.summaryBar} aria-hidden="true">
                {segments.map((key) => (
                  <span key={key} data-trend={key} style={{ flexGrow: counts[key] }} />
                ))}
              </div>
              <div className={styles.summaryLegend}>
                {segments.map((key) => (
                  <span key={key}>{t(`trend.${key}`, { count: counts[key] })}</span>
                ))}
              </div>
            </div>
          ) : null}
          <Link href={poolHref} className={styles.editLink}>
            <Settings2 size={16} aria-hidden="true" />
            {t("editCta")}
          </Link>
        </div>
      </header>

      <div className={styles.body}>
        {topPick ? (
          <TopPickCard
            locale={locale}
            patch={currentPatch}
            previousPatch={homeMetaStats.previousPatch}
            performance={topPick}
          />
        ) : null}

        {others.length > 0 ? (
          <div className={styles.list}>
            <div className={styles.listHead} aria-hidden="true">
              <span>{t("columnCharacter")}</span>
              <span>{t("columnTier")}</span>
              <span>{t("columnRpChange")}</span>
              <span>{t("averageRp")}</span>
              <span>{t("winRate")}</span>
            </div>
            <ul>
              {others.map((performance) => (
                <CompareRow
                  key={`${performance.charCode}:${performance.weaponCode}`}
                  locale={locale}
                  patch={currentPatch}
                  performance={performance}
                  maxDelta={maxDelta}
                />
              ))}
            </ul>
            {homeMetaStats.previousPatch && maxDelta > 0 ? (
              <p className={styles.listNote}>
                {t("barNote", { patch: homeMetaStats.previousPatch })}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
