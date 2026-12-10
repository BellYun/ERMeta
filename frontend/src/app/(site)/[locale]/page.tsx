import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getAllPatchVersions } from "@/data/patch-notes";
import { PatchHomePage } from "@/features/home/components/PatchHomePage";
import { getCachedHomeMetaStats } from "@/features/home/lib/homeMetaServer";
import {
  HOME_META_FALLBACK_PATCH,
  createEmptyHomeMetaStats,
} from "@/features/home/lib/homeMetaShared";
import { getPatches } from "@/features/patches/lib/getPatches";
import { LANGUAGE_BY_ROUTE_LOCALE, ROUTE_LOCALES, isRouteLocale } from "@/i18n/routing";
import { buildLocalizedAlternates, localizeRoutePath } from "@/shared/lib/seoLocales";
import { BASE_URL } from "@/shared/lib/siteMetadata";
import { getMessage, loadIntlMessages, OG_LOCALE_BY_LANGUAGE } from "@/shared/lib/staticIntl";

export const revalidate = false;
export const dynamic = "force-static";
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
  const title = `${getMessage(messages, "patchHome.entryTitle").replace(/\s+/g, " ")} | ${getMessage(messages, "rootMetadata.siteName")}`;
  const description = getMessage(messages, "patchHome.entryDescription");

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
      url: localizeRoutePath("/", locale),
    },
    twitter: {
      title,
      description,
    },
    alternates: buildLocalizedAlternates("/", locale),
    robots: {
      index: locale === "ko" || locale === "ja",
      follow: true,
    },
  };
}

export default async function LocalizedHomePage({ params }: LocalePageProps) {
  const { locale } = await params;

  if (!isRouteLocale(locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const availablePatches = await getPatches();
  const currentStatsPatch = availablePatches[0] ?? HOME_META_FALLBACK_PATCH;
  const currentPatch = getAllPatchVersions()[0] ?? currentStatsPatch;
  let homeMetaStats = createEmptyHomeMetaStats(currentStatsPatch);

  try {
    homeMetaStats = await getCachedHomeMetaStats(currentStatsPatch);
  } catch {
    homeMetaStats = createEmptyHomeMetaStats(currentStatsPatch);
  }

  return (
    <PatchHomePage locale={locale} currentPatch={currentPatch} homeMetaStats={homeMetaStats} />
  );
}
