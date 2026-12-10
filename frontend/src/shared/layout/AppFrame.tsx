import Link from "next/link";
import type { ReactNode } from "react";
import {
  ADSENSE_SLOT_RESERVATIONS,
  ADSENSE_SLOTS,
  canRenderAdSlot,
} from "@/features/ads/components/adsenseConfig";
import { ViewportAdSlot } from "@/features/ads/components/ViewportAdSlot";
import type { RouteLocale } from "@/i18n/routing";
import { Header } from "@/shared/layout/Header";
import { localizeRoutePath } from "@/shared/lib/seoLocales";
import { getMessage, type IntlMessages } from "@/shared/lib/staticIntl";

interface AppFrameProps {
  children: ReactNode;
  messages: IntlMessages;
  currentPatch?: string;
  patchAnalysisPatch?: string;
  shellId?: string;
  seoLocaleShell?: boolean;
  routeLocale?: RouteLocale;
  mainId?: string;
}

export function AppFrame({
  children,
  messages,
  currentPatch = "",
  patchAnalysisPatch = "",
  shellId,
  seoLocaleShell = false,
  routeLocale,
  mainId = "main",
}: AppFrameProps) {
  const showLeftRailAd = canRenderAdSlot(ADSENSE_SLOTS.siteRailLeft);
  const showRightRailAd = canRenderAdSlot(ADSENSE_SLOTS.siteRailRight);
  const showRailAds = showLeftRailAd || showRightRailAd;
  const footerHref = (pathname: string) =>
    routeLocale ? localizeRoutePath(pathname, routeLocale) : pathname;

  return (
    <div
      id={shellId}
      data-seo-locale-shell={seoLocaleShell ? "" : undefined}
      className="app-shell min-h-screen"
    >
      <a
        href={`#${mainId}`}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:border focus:border-[var(--color-border)] focus:bg-[var(--color-surface)] focus:px-3 focus:py-2 focus:text-[var(--color-foreground)] focus:outline-none"
      >
        {getMessage(messages, "layout.skipToMain")}
      </a>
      <div className="app-canvas min-h-screen overflow-x-clip bg-[var(--color-background)]">
        <div className="min-w-0 flex flex-col">
          <Header currentPatch={currentPatch} patchAnalysisPatch={patchAnalysisPatch} />
          <div
            className={
              showRailAds
                ? "app-layout mx-auto grid w-full max-w-[1720px] grid-cols-1 gap-4 px-3 pt-4 pb-8 sm:px-4 sm:pt-5 sm:pb-10 lg:px-6 lg:pt-5 lg:pb-8 min-[1280px]:grid-cols-[178px_minmax(0,1fr)] min-[1700px]:grid-cols-[178px_minmax(0,1fr)_178px]"
                : "app-layout mx-auto w-full max-w-[1440px] px-3 pt-4 pb-8 sm:px-4 sm:pt-5 sm:pb-10 lg:px-6 lg:pt-5 lg:pb-8"
            }
          >
            {showRailAds ? (
              <aside
                className="relative z-10 hidden min-[1280px]:block"
                aria-label="Left advertisement"
              >
                {showLeftRailAd ? (
                  <div className="sticky top-[5.5rem] w-full">
                    <ViewportAdSlot
                      slot={ADSENSE_SLOTS.siteRailLeft}
                      slotName="site_rail_left"
                      minViewportWidth={1280}
                      format="vertical"
                      responsive={false}
                      reservation={ADSENSE_SLOT_RESERVATIONS.siteRail}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-2"
                    />
                  </div>
                ) : null}
              </aside>
            ) : null}
            <main id={mainId} className="app-main min-w-0 flex-1">
              {children}
            </main>
            {showRailAds ? (
              <aside
                className="relative z-10 hidden min-[1700px]:block"
                aria-label="Right advertisement"
              >
                {showRightRailAd ? (
                  <div className="sticky top-[5.5rem] w-full">
                    <ViewportAdSlot
                      slot={ADSENSE_SLOTS.siteRailRight}
                      slotName="site_rail_right"
                      minViewportWidth={1700}
                      format="vertical"
                      responsive={false}
                      reservation={ADSENSE_SLOT_RESERVATIONS.siteRail}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-2"
                    />
                  </div>
                ) : null}
              </aside>
            ) : null}
          </div>
          <footer className="site-footer border-t border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="site-footer__inner mx-auto flex w-full max-w-[1440px] flex-col gap-2.5 px-4 py-5 text-[11px] leading-relaxed text-[var(--color-muted-foreground)] lg:px-6">
              <div className="site-footer__line flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="site-footer__brand">ER&amp;GG</span>
                <span className="text-[var(--color-border)]">&middot;</span>
                <Link
                  href={footerHref("/about")}
                  prefetch={false}
                  className="min-h-[44px] sm:min-h-0 flex items-center hover:text-[var(--color-foreground)] transition-colors touch-manipulation"
                >
                  {getMessage(messages, "layout.about")}
                </Link>
                <span className="text-[var(--color-border)]">&middot;</span>
                <Link
                  href={footerHref("/methodology")}
                  prefetch={false}
                  className="min-h-[44px] sm:min-h-0 flex items-center hover:text-[var(--color-foreground)] transition-colors touch-manipulation"
                >
                  {getMessage(messages, "layout.methodology")}
                </Link>
                <span className="text-[var(--color-border)]">&middot;</span>
                <Link
                  href={footerHref("/terms")}
                  prefetch={false}
                  className="min-h-[44px] sm:min-h-0 flex items-center hover:text-[var(--color-foreground)] transition-colors touch-manipulation"
                >
                  {getMessage(messages, "layout.terms")}
                </Link>
                <span className="text-[var(--color-border)]">&middot;</span>
                <Link
                  href={footerHref("/privacy")}
                  prefetch={false}
                  className="min-h-[44px] sm:min-h-0 flex items-center hover:text-[var(--color-foreground)] transition-colors touch-manipulation"
                >
                  {getMessage(messages, "layout.privacy")}
                </Link>
                <span className="text-[var(--color-border)]">&middot;</span>
                <Link
                  href={footerHref("/updates")}
                  prefetch={false}
                  className="min-h-[44px] sm:min-h-0 flex items-center hover:text-[var(--color-foreground)] transition-colors touch-manipulation"
                >
                  {getMessage(messages, "layout.updates")}
                </Link>
                <span className="text-[var(--color-border)]">&middot;</span>
                <a
                  href="/sitemap.xml"
                  className="min-h-[44px] sm:min-h-0 flex items-center hover:text-[var(--color-foreground)] transition-colors touch-manipulation"
                >
                  {getMessage(messages, "layout.sitemap")}
                </a>
              </div>
              <p>{getMessage(messages, "layout.apiAttribution")}</p>
              <p>{getMessage(messages, "layout.disclaimer")}</p>
              <p className="text-[var(--color-muted-foreground)]">
                {getMessage(messages, "layout.copyright").replace(
                  "{year}",
                  String(new Date().getFullYear())
                )}
              </p>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
