import { BarChart3 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import type { CharacterStatsResponse } from "@/app/api/character/stats/[characterCode]/route";
import {
  ADSENSE_SLOT_RESERVATIONS,
  ADSENSE_SLOTS,
  canRenderAdSlot,
} from "@/features/ads/components/adsenseConfig";
import { AdSlot } from "@/features/ads/components/AdSlot";
import { CharacterAnalysisClient } from "@/features/character/components/CharacterAnalysisClient";
import {
  getCharacterAffinityGroupName,
  getCharacterAffinityProfiles,
  getCharacterAffinitySubtype,
  getCharacterAffinityTypeMembers,
  getCharacterRisingCompositions,
} from "@/features/character/lib/characterAffinity";
import { getInitialCharacterLabData } from "@/features/character/lib/characterAnalysisServer";
import { buildFallbackMap, resolveCharacterName } from "@/features/character/lib/characterMap";
import { DEFAULT_CHARACTER_ANALYSIS_TIER } from "@/features/character/lib/characterTier";
import { resolveWeaponName } from "@/features/character/lib/weaponMap";
import { buildHomeMetaView } from "@/features/home/lib/homeMetaShared";
import { buildHomeMetaStats } from "@/features/home/lib/homeMetaSnapshot";
import { computeCharacterMetaTiers } from "@/features/rankings/components/utils";
import {
  isRemoteSnapshotStale,
  type SnapshotPointer,
} from "@/features/season-recap/lib/seasonSnapshot";
import { readSnapshotStatRows } from "@/features/season-recap/lib/server/seasonSnapshot";
import { LANGUAGE_BY_ROUTE_LOCALE, type RouteLocale } from "@/i18n/routing";
import { localizeRoutePath } from "@/shared/lib/seoLocales";
import { loadL10nMap } from "@/shared/lib/serverL10n";
import { BASE_URL } from "@/shared/lib/siteMetadata";
import { SectionErrorBoundary } from "@/shared/ui/SectionErrorBoundary";
import styles from "./CharacterAnalysis.module.css";

interface CharacterPageContentProps {
  locale: RouteLocale;
  code: number;
  patches: string[];
  snapshotPointer?: SnapshotPointer | null;
  initialStats: CharacterStatsResponse | null;
  initialPrevStats: CharacterStatsResponse | null;
}

function CharacterAnalysisFallback() {
  return (
    <div className={styles.workspace} aria-busy="true">
      <div className={styles.hero} aria-hidden="true">
        <div className="h-44 rounded-lg bg-[var(--studio-raised)]" />
      </div>
      <div className={styles.cheatSheet} aria-hidden="true">
        <div className={styles.cheatSheetHeading}>
          <div className="h-5 w-40 bg-[var(--studio-raised)]" />
        </div>
        <div className={styles.cheatGrid}>
          <div className={styles.cheatTraits}>
            <div className="h-80 bg-[var(--studio-raised)]" />
          </div>
          <div className={styles.cheatPath}>
            <div className="h-80 bg-[var(--studio-raised)]" />
          </div>
        </div>
      </div>
      <div className={styles.matchupSplit} aria-hidden="true">
        {[0, 1].map((index) => (
          <div key={index} className={styles.matchupCard}>
            <div className="h-48 bg-[var(--studio-raised)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

function formatPercent(value: number) {
  return `${value.toFixed(1)}%`;
}

function buildCharacterSeoJsonLd(
  locale: RouteLocale,
  code: number,
  characterName: string,
  stats: CharacterStatsResponse,
  topWeaponName: string | null
) {
  const path = localizeRoutePath(`/character/${code}`, locale);
  const inLanguage = locale === "ja" ? "ja-JP" : locale === "ko" ? "ko-KR" : "en-US";

  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name:
      locale === "ko"
        ? `${characterName} 이터널리턴 ${stats.patchVersion} 통계`
        : `${characterName} Eternal Return ${stats.patchVersion} stats`,
    description:
      locale === "ko"
        ? `${characterName}의 승률, 픽률, 평균 RP, 무기, 조합 데이터입니다.`
        : `${characterName} win rate, pick rate, average RP, recommended weapon, and team composition stats.`,
    url: `${BASE_URL}${path}`,
    inLanguage,
    keywords: [
      characterName,
      "Eternal Return",
      "이터널리턴",
      "build",
      "traits",
      "weapon",
      stats.patchVersion,
      topWeaponName,
    ].filter(Boolean),
    variableMeasured: [
      { "@type": "PropertyValue", name: "Win rate", value: formatPercent(stats.winRate) },
      { "@type": "PropertyValue", name: "Pick rate", value: formatPercent(stats.pickRate) },
      { "@type": "PropertyValue", name: "Average RP", value: stats.averageRP.toFixed(1) },
      { "@type": "PropertyValue", name: "Placement rate", value: formatPercent(stats.top3Rate) },
      { "@type": "PropertyValue", name: "Sample size", value: stats.totalGames },
      ...(topWeaponName
        ? [{ "@type": "PropertyValue", name: "Main weapon", value: topWeaponName }]
        : []),
    ],
  };
}

function CharacterStructuredData({
  locale,
  code,
  stats,
}: {
  locale: RouteLocale;
  code: number;
  stats: CharacterStatsResponse;
}) {
  if (stats.totalGames <= 0) return null;

  const language = LANGUAGE_BY_ROUTE_LOCALE[locale];
  const l10n = loadL10nMap(language);
  const characterName = resolveCharacterName(code, l10n, buildFallbackMap());
  const topWeapon = stats.weapons[0] ?? null;
  const topWeaponName = topWeapon ? resolveWeaponName(topWeapon.bestWeapon, l10n) : null;
  const jsonLd = buildCharacterSeoJsonLd(locale, code, characterName, stats, topWeaponName);

  return (
    <script
      type="application/ld+json"
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}

export async function CharacterPageContent({
  locale,
  code,
  patches,
  snapshotPointer,
  initialStats,
  initialPrevStats,
}: CharacterPageContentProps) {
  const currentPatch = patches[0];
  const [t, initialMetaTiers] = await Promise.all([
    getTranslations({ locale, namespace: "characterPage" }),
    (async () => {
      if (!currentPatch) return {};

      try {
        const rows = await readSnapshotStatRows(currentPatch, snapshotPointer);
        const metaStats = buildHomeMetaStats(currentPatch, null, rows, []);
        const rankings = buildHomeMetaView(metaStats, DEFAULT_CHARACTER_ANALYSIS_TIER).rankingData
          .rankings;
        return computeCharacterMetaTiers(rankings, code);
      } catch {
        return {};
      }
    })(),
  ]);
  const weaponTypeProfiles = Object.fromEntries(
    getCharacterAffinityProfiles(code).map(({ group, member }) => {
      const risingCompositions = getCharacterRisingCompositions(member.profileKey)
        .toSorted((a, b) => b.adjustedResidual - a.adjustedResidual || b.games - a.games)
        .slice(0, 20);

      return [
        member.weapon == null ? "default" : String(member.weapon),
        {
          groupId: group.id,
          role: group.role,
          groupName: getCharacterAffinityGroupName(group, locale),
          subtype: getCharacterAffinitySubtype(member),
          peers: group.primaryMembers
            .filter((peer) => peer.profileKey !== member.profileKey)
            .map((peer) => ({
              profileKey: peer.profileKey,
              characterCode: peer.characterCode,
              characterName: peer.characterName,
              weapon: peer.weapon,
              weaponName: peer.weaponName,
            })),
          signatures: risingCompositions.map((signature) => ({
            partnerTypes: signature.partnerTypes.map((partner) => ({
              role: partner.role,
              fitRole: partner.fitRole,
              members: getCharacterAffinityTypeMembers(partner.role, partner.fitRole).map(
                (typeMember) => ({
                  profileKey: typeMember.profileKey,
                  characterCode: typeMember.characterCode,
                  characterName: typeMember.characterName,
                  weapon: typeMember.weapon,
                  weaponName: typeMember.weaponName,
                })
              ),
            })),
            roleComposition: signature.roleComposition,
            games: signature.games,
            adjustedResidual: signature.adjustedResidual,
          })),
        },
      ];
    })
  );

  return (
    <div className={`page-shell character-studio ${styles.page}`}>
      <header className={styles.intro}>
        <h1>{t("title")}</h1>
        {currentPatch ? (
          <span>
            <BarChart3 size={12} aria-hidden="true" />
            {t("patchBase", { patch: currentPatch })}
          </span>
        ) : null}
        <p className="sr-only">{t("subtitle")}</p>
      </header>

      {initialStats ? (
        <CharacterStructuredData locale={locale} code={code} stats={initialStats} />
      ) : null}

      <div className="min-h-[640px]">
        <SectionErrorBoundary sectionName={t("sectionName")}>
          <Suspense fallback={<CharacterAnalysisFallback />}>
            <CharacterAnalysisClient
              key={code}
              initialPatches={patches}
              snapshotPointer={snapshotPointer}
              staleSnapshotVersion={
                snapshotPointer && isRemoteSnapshotStale(snapshotPointer.version)
                  ? snapshotPointer.version
                  : null
              }
              initialStats={initialStats}
              initialPrevStats={initialPrevStats}
              initialMetaTiers={initialMetaTiers}
              code={code}
              labData={getInitialCharacterLabData(code)}
              weaponTypeProfiles={weaponTypeProfiles}
              afterOverview={
                canRenderAdSlot(ADSENSE_SLOTS.characterAnalysis) ? (
                  <AdSlot
                    slot={ADSENSE_SLOTS.characterAnalysis}
                    slotName="character_analysis_top"
                    format="horizontal"
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 sm:px-4"
                    reservation={ADSENSE_SLOT_RESERVATIONS.contentHorizontal}
                  />
                ) : null
              }
            />
          </Suspense>
        </SectionErrorBoundary>
      </div>
    </div>
  );
}
