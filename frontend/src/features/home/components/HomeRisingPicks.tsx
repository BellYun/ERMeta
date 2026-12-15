import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  buildFallbackMap,
  getCharacterHalfImageUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { resolveWeaponName } from "@/features/character/lib/weaponMap";
import { findRisingEvidence } from "@/features/home/lib/risingEvidence";
import {
  findRisingWinRate,
  getRisingMinGames,
  type RisingWinRateRow,
} from "@/features/home/lib/risingWinRate";
import type { RankingResponse } from "@/features/rankings/lib/ranking";
import { type ActiveRouteLocale, patchDataLanguage } from "@/i18n/routing";
import { localizeRoutePath } from "@/shared/lib/seoLocales";
import { loadL10nMap } from "@/shared/lib/serverL10n";
import styles from "./PatchHomePage.module.css";

const MAX_CARDS = 5;
const MIN_CARDS = 3;
const fallbackMap = buildFallbackMap();

export async function HomeRisingPicks({
  locale,
  rankingData,
}: {
  locale: ActiveRouteLocale;
  rankingData: RankingResponse;
}) {
  const { rankings, previousRankings, patchVersion, previousPatch } = rankingData;
  if (!previousPatch) return null;

  const rising = findRisingWinRate(rankings, previousRankings);
  if (rising.length < MIN_CARDS) return null;

  const t = await getTranslations({ locale, namespace: "patchHome.rising" });
  const names = loadL10nMap(patchDataLanguage(locale));
  const withEvidence = rising.map((row) => ({
    row,
    evidence: findRisingEvidence(row, patchVersion, names),
  }));
  // 직접 버프로 오른 실험체를 먼저, 그다음 상승폭 순 (findRisingWinRate가 이미 상승폭 순).
  const cards = [
    ...withEvidence.filter((c) => c.evidence.kind === "direct"),
    ...withEvidence.filter((c) => c.evidence.kind !== "direct"),
  ].slice(0, MAX_CARDS);

  const minGames = getRisingMinGames(rankings);
  const number = new Intl.NumberFormat(locale);
  const rankingsHref = localizeRoutePath("/rankings", locale);

  return (
    <section className={styles.section} aria-labelledby="home-rising-title">
      <header className={styles.sectionHeading}>
        <div>
          <h2 id="home-rising-title">{t("title")}</h2>
          <p>
            {t("basis", {
              previous: previousPatch,
              patch: patchVersion,
              games: number.format(minGames),
            })}
          </p>
        </div>
        <Link href={rankingsHref}>
          {t("more")} <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </header>

      <ol className={styles.risingRow}>
        {cards.map(({ row, evidence }, index) => {
          const name = resolveCharacterName(row.characterNum, names, fallbackMap);
          const weapon = resolveWeaponName(row.bestWeapon, names);
          const href = localizeRoutePath(
            `/character/${row.characterNum}?weapon=${row.bestWeapon}`,
            locale
          );
          return (
            <li key={`${row.characterNum}:${row.bestWeapon}`} className={styles.risingItem}>
              <Link href={href} className={styles.risingCard}>
                <div className={styles.risingArt}>
                  <Image
                    src={getCharacterHalfImageUrl(row.characterNum)}
                    alt=""
                    aria-hidden="true"
                    fill
                    sizes="(max-width: 640px) 60vw, 220px"
                    className="object-cover object-top"
                    priority={index < 2}
                  />
                </div>
                <div className={styles.risingBody}>
                  <div className={styles.risingIdentity}>
                    <span className={styles.risingName}>{name}</span>
                    <span className={styles.risingWeapon}>{weapon}</span>
                  </div>
                  <div className={styles.risingMetric}>
                    <span className={styles.risingLabel}>{t("winRate")}</span>
                    <span className={styles.risingValue}>{row.winRate.toFixed(1)}%</span>
                    <span className={styles.risingDelta}>▲ {row.winRateDelta.toFixed(1)}%p</span>
                  </div>
                  {(() => {
                    const rpDelta = row.averageRP - row.previousAverageRP;
                    const tone = rpDelta > 0.05 ? "up" : rpDelta < -0.05 ? "down" : "flat";
                    return (
                      <div className={styles.risingRp}>
                        <span className={styles.risingLabel}>{t("averageRp")}</span>
                        <span className={styles.risingRpValue}>
                          {row.averageRP > 0 ? "+" : ""}
                          {row.averageRP.toFixed(1)}
                        </span>
                        <span className={styles.risingRpDelta} data-tone={tone}>
                          {tone === "up" ? "▲" : tone === "down" ? "▼" : "–"}{" "}
                          {Math.abs(rpDelta).toFixed(1)}
                        </span>
                      </div>
                    );
                  })()}
                  <p className={styles.risingFrom}>
                    {t("from", {
                      previous: previousPatch,
                      rate: row.previousWinRate.toFixed(1),
                    })}
                  </p>
                  <div className={styles.risingEvidence} data-kind={evidence.kind}>
                    <span className={styles.risingTag}>{t(`evidence.${evidence.kind}`)}</span>
                    <span className={styles.risingReason}>
                      {evidence.kind === "direct"
                        ? [evidence.target, evidence.value].filter(Boolean).join(" · ")
                        : evidence.kind === "indirect"
                          ? t("indirectBody", { items: evidence.names.join(", ") })
                          : t("noneBody")}
                    </span>
                  </div>
                  {evidence.kind === "direct" && evidence.indirect.length > 0 ? (
                    <div className={styles.risingAlso} data-kind="indirect">
                      <span className={styles.risingTag}>{t("evidence.indirect")}</span>
                      <span className={styles.risingReason}>
                        {t("indirectBody", { items: evidence.indirect.slice(0, 2).join(", ") })}
                        {evidence.indirect.length > 2 ? ` +${evidence.indirect.length - 2}` : ""}
                      </span>
                    </div>
                  ) : null}
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
