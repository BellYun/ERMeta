import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { HomePageContent } from "@/features/home/components/HomePageContent";
import { getCachedHomeMetaStats } from "@/features/home/lib/homeMetaServer";
import {
  DEFAULT_HOME_TIER,
  HOME_META_FALLBACK_PATCH,
  buildHomeMetaView,
  createEmptyHomeMetaStats,
} from "@/features/home/lib/homeMetaShared";
import { getPatches } from "@/features/patches/lib/getPatches";
import { fetchRemoteSnapshotPointer } from "@/features/season-recap/lib/seasonSnapshot";
import { LANGUAGE_BY_ROUTE_LOCALE, ROUTE_LOCALES, isRouteLocale } from "@/i18n/routing";
import { buildLocalizedAlternates, localizeRoutePath } from "@/shared/lib/seoLocales";
import { BASE_URL } from "@/shared/lib/siteMetadata";
import { getMessage, loadIntlMessages, OG_LOCALE_BY_LANGUAGE } from "@/shared/lib/staticIntl";

export const revalidate = 10800;
export const dynamicParams = false;

interface LocalePageProps {
  params: Promise<{ locale: string }>;
}

export function generateStaticParams() {
  return ROUTE_LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;

  if (!isRouteLocale(locale)) {
    notFound();
  }
  const language = LANGUAGE_BY_ROUTE_LOCALE[locale];

  const messages = await loadIntlMessages(language);
  const title = `${getMessage(messages, "navigation.characterRankings")} | ${getMessage(messages, "rootMetadata.siteName")}`;
  const description = getMessage(messages, "rootMetadata.description");

  return {
    metadataBase: new URL(BASE_URL),
    title: { absolute: title },
    description,
    keywords: [
      getMessage(messages, "rootMetadata.keywords.brand"),
      getMessage(messages, "rootMetadata.keywords.gameEn"),
      getMessage(messages, "rootMetadata.keywords.tierList"),
      getMessage(messages, "rootMetadata.keywords.meta"),
      getMessage(messages, "rootMetadata.keywords.winRate"),
      getMessage(messages, "rootMetadata.keywords.pickRate"),
      getMessage(messages, "rootMetadata.keywords.stats"),
    ],
    openGraph: {
      locale: OG_LOCALE_BY_LANGUAGE[language] ?? "ja_JP",
      title,
      description,
      url: localizeRoutePath("/rankings", locale),
    },
    twitter: {
      title,
      description,
    },
    alternates: buildLocalizedAlternates("/rankings", locale),
    robots: {
      index: locale === "ko" || locale === "ja",
      follow: true,
    },
  };
}

export default async function LocalizedRankingsPage({ params }: LocalePageProps) {
  const { locale } = await params;

  if (!isRouteLocale(locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const pointer = await fetchRemoteSnapshotPointer();
  const availablePatches = await getPatches(pointer);
  const currentPatch = availablePatches[0] ?? HOME_META_FALLBACK_PATCH;
  const patches = [currentPatch, ...availablePatches.filter((patch) => patch !== currentPatch)];
  let homeMetaStats = createEmptyHomeMetaStats(currentPatch);

  try {
    homeMetaStats = await getCachedHomeMetaStats(currentPatch, pointer);
  } catch {
    homeMetaStats = createEmptyHomeMetaStats(currentPatch);
  }

  const initialView = buildHomeMetaView(homeMetaStats, DEFAULT_HOME_TIER);

  return (
    <HomePageContent
      locale={locale}
      snapshotPointer={pointer}
      patches={patches}
      currentPatch={currentPatch}
      homeMetaStats={homeMetaStats}
      rankingData={initialView.rankingData}
    />
  );
}
