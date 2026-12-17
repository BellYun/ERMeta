import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import "../../globals.css";
import type { ReactNode } from "react";
import { getAllPatchVersions } from "@/data/patch-notes";
import { AICoachWidget } from "@/features/ai-coach/components/AICoachWidget";
import { getPatchAnalysisVersions } from "@/features/patches/lib/patchAnalysis";
import { hasRemoteSeasonSnapshot } from "@/features/season-recap/lib/seasonSnapshot";
import {
  LANGUAGE_BY_ROUTE_LOCALE,
  ROUTE_LOCALES,
  isRouteLocale,
  PATCH_PAGE_LOCALES,
} from "@/i18n/routing";
import { AppFrame } from "@/shared/layout/AppFrame";
import { geistSans } from "@/shared/lib/geistFont";
import { loadL10nSeed } from "@/shared/lib/serverL10n";
import { buildSiteMetadata, buildWebsiteStructuredData } from "@/shared/lib/siteMetadata";
import { loadLocaleMessages } from "@/shared/lib/staticIntl";
import { FontStylesheetLinks } from "@/shared/providers/FontStylesheetLinks";
import { L10nProvider } from "@/shared/providers/L10nProvider";
import { RootDocumentExtras } from "@/shared/providers/RootDocumentExtras";
import { ThemeInitScript } from "@/shared/providers/ThemeInitScript";
import FeedbackWidget from "@/shared/ui/FeedbackWidget";

function isLayoutLocale(locale: string): locale is (typeof PATCH_PAGE_LOCALES)[number] {
  return PATCH_PAGE_LOCALES.some((candidate) => candidate === locale);
}

interface LocaleLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export function generateStaticParams() {
  return ROUTE_LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LocaleLayoutProps): Promise<Metadata> {
  const { locale } = await params;

  if (!isLayoutLocale(locale)) {
    notFound();
  }

  return buildSiteMetadata(LANGUAGE_BY_ROUTE_LOCALE[locale], locale);
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale } = await params;

  if (!isLayoutLocale(locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const language = LANGUAGE_BY_ROUTE_LOCALE[locale];
  const initialMessages = await loadLocaleMessages(locale);
  const structuredData = buildWebsiteStructuredData(language, locale, initialMessages);
  const initialL10nSeed = loadL10nSeed(language);
  const htmlLang = locale;
  const currentPatch = getAllPatchVersions()[0] ?? "";
  const patchAnalysisPatch = getPatchAnalysisVersions()[0] ?? "";

  return (
    <html lang={htmlLang} className={geistSans.variable} suppressHydrationWarning>
      <head>
        {hasRemoteSeasonSnapshot && (
          <link
            rel="preload"
            href="/api/season-snapshot/manifest.json"
            as="fetch"
            crossOrigin="anonymous"
          />
        )}
        <FontStylesheetLinks />
        <ThemeInitScript />
      </head>
      <body>
        <L10nProvider
          initialL10nSeed={initialL10nSeed}
          initialMessages={initialMessages}
          initialLanguage={language}
        >
          <AppFrame
            shellId={`locale-shell-${locale}`}
            messages={initialMessages}
            currentPatch={currentPatch}
            patchAnalysisPatch={patchAnalysisPatch}
            routeLocale={isRouteLocale(locale) ? locale : "en"}
          >
            {children}
          </AppFrame>
          <FeedbackWidget />
          <AICoachWidget />
        </L10nProvider>
        <RootDocumentExtras />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData),
          }}
        />
      </body>
    </html>
  );
}
