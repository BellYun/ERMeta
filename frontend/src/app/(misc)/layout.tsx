import type { Metadata } from "next";
import "../globals.css";
import type { ReactNode } from "react";
import { DEFAULT_LANGUAGE } from "@/shared/lib/detectLanguage";
import { geistSans } from "@/shared/lib/geistFont";
import { loadL10nSeed } from "@/shared/lib/serverL10n";
import { HTML_LANG_BY_LANGUAGE, loadIntlMessages } from "@/shared/lib/staticIntl";
import { FontStylesheetLinks } from "@/shared/providers/FontStylesheetLinks";
import { L10nProvider } from "@/shared/providers/L10nProvider";
import { RootDocumentExtras } from "@/shared/providers/RootDocumentExtras";
import { ThemeInitScript } from "@/shared/providers/ThemeInitScript";

export async function generateMetadata(): Promise<Metadata> {
  return {
    robots: {
      index: false,
      follow: false,
      googleBot: {
        index: false,
        follow: false,
      },
    },
  };
}

export default async function MiscLayout({ children }: { children: ReactNode }) {
  const initialMessages = await loadIntlMessages(DEFAULT_LANGUAGE);
  const initialL10nSeed = loadL10nSeed(DEFAULT_LANGUAGE);

  return (
    <html
      lang={HTML_LANG_BY_LANGUAGE[DEFAULT_LANGUAGE] ?? "ko"}
      className={geistSans.variable}
      suppressHydrationWarning
    >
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
          {children}
        </L10nProvider>
        <RootDocumentExtras />
      </body>
    </html>
  );
}
