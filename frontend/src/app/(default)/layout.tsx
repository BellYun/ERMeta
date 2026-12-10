import type { Metadata } from "next";
import "../globals.css";
import type { ReactNode } from "react";
import { getStatsPatchVersions } from "@/data/patch-notes";
import { getPatchAnalysisVersions } from "@/features/patches/lib/patchAnalysis";
import { DEFAULT_ROUTE_LOCALE } from "@/i18n/routing";
import { AppFrame } from "@/shared/layout/AppFrame";
import { DEFAULT_LANGUAGE } from "@/shared/lib/detectLanguage";
import { loadL10nSeed } from "@/shared/lib/serverL10n";
import { buildDefaultSiteMetadata, buildWebsiteStructuredData } from "@/shared/lib/siteMetadata";
import { HTML_LANG_BY_LANGUAGE, loadIntlMessages } from "@/shared/lib/staticIntl";
import { FontStylesheetLinks } from "@/shared/providers/FontStylesheetLinks";
import { L10nProvider } from "@/shared/providers/L10nProvider";
import { RootDocumentExtras } from "@/shared/providers/RootDocumentExtras";
import { ThemeInitScript } from "@/shared/providers/ThemeInitScript";
import FeedbackWidget from "@/shared/ui/FeedbackWidget";

export async function generateMetadata(): Promise<Metadata> {
  return buildDefaultSiteMetadata();
}

export default async function DefaultLayout({ children }: { children: ReactNode }) {
  const initialMessages = await loadIntlMessages(DEFAULT_LANGUAGE);
  const initialL10nSeed = loadL10nSeed(DEFAULT_LANGUAGE);
  const structuredData = buildWebsiteStructuredData(
    DEFAULT_LANGUAGE,
    DEFAULT_ROUTE_LOCALE,
    initialMessages
  );
  const currentPatch = getStatsPatchVersions()[0] ?? "";
  const patchAnalysisPatch = getPatchAnalysisVersions()[0] ?? "";

  return (
    <html lang={HTML_LANG_BY_LANGUAGE[DEFAULT_LANGUAGE] ?? "ko"} suppressHydrationWarning>
      <head>
        <FontStylesheetLinks />
        <ThemeInitScript />
      </head>
      <body>
        <L10nProvider
          initialL10nSeed={initialL10nSeed}
          initialMessages={initialMessages}
          initialLanguage={DEFAULT_LANGUAGE}
        >
          <AppFrame
            shellId="default-ko-shell"
            messages={initialMessages}
            currentPatch={currentPatch}
            patchAnalysisPatch={patchAnalysisPatch}
            routeLocale={DEFAULT_ROUTE_LOCALE}
          >
            {children}
          </AppFrame>
          <FeedbackWidget />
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
