"use client";

import { ChevronDown, Menu, MessageSquarePlus, Moon, Search, Sun, X } from "lucide-react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { CharacterSearchCombobox } from "@/components/features/character-analysis/CharacterSearchCombobox";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { resolveAnnouncementCollapsed } from "@/components/layout/announcementScroll";
import { LocaleRecommendationBanner } from "@/components/layout/LocaleRecommendationBanner";
import { Navigation } from "@/components/layout/Navigation";
import { getNavigationConfig } from "@/components/layout/navigationConfig";
import { IntentPrefetchLink } from "@/components/navigation/IntentPrefetchLink";
import { Button } from "@/components/ui/button";

function LabNavigation({ links }: { links: ReturnType<typeof getNavigationConfig>["lab"] }) {
  const t = useTranslations("navigation");
  const [open, setOpen] = React.useState(false);
  const menuId = React.useId();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const hoverCloseTimerRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const cancelHoverClose = React.useCallback(() => {
    clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = undefined;
  }, []);

  const close = React.useCallback(() => {
    cancelHoverClose();
    setOpen(false);
  }, [cancelHoverClose]);

  const closeAndRestoreFocus = React.useCallback(() => {
    close();
    triggerRef.current?.focus();
  }, [close]);

  React.useEffect(() => cancelHoverClose, [cancelHoverClose]);

  React.useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        close();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAndRestoreFocus();
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [close, closeAndRestoreFocus, open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return;
        cancelHoverClose();
        setOpen(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "mouse") return;
        cancelHoverClose();
        hoverCloseTimerRef.current = setTimeout(() => {
          hoverCloseTimerRef.current = undefined;
          const focusedElement = document.activeElement;
          if (!rootRef.current?.contains(focusedElement) || focusedElement === triggerRef.current) {
            setOpen(false);
          }
        }, 140);
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          close();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        data-active={links.some((link) => link.isActive)}
        className="site-navigation__link cursor-pointer gap-1"
        onClick={() => {
          cancelHoverClose();
          setOpen((previous) => !previous);
        }}
      >
        {t("lab")}
        <ChevronDown aria-hidden="true" className="site-navigation-lab__chevron size-3.5" />
      </button>
      <div id={menuId} hidden={!open} className="site-navigation-lab__menu">
        {links.map(({ href, labelKey, icon: Icon, isActive, badge }) => (
          <IntentPrefetchLink
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            onClick={closeAndRestoreFocus}
            className="site-navigation-lab__item"
          >
            <Icon aria-hidden="true" className="size-4" strokeWidth={2} />
            <span>{t(labelKey)}</span>
            {badge && <span className="site-navigation-lab__badge">{badge}</span>}
          </IntentPrefetchLink>
        ))}
      </div>
    </div>
  );
}

interface HeaderProps {
  currentPatch: string;
  patchAnalysisPatch?: string;
}

type Theme = "light" | "dark";

const THEME_STORAGE_KEY = "ergg-theme";

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export function Header({ currentPatch, patchAnalysisPatch }: HeaderProps) {
  const t = useTranslations("header");
  const tNav = useTranslations("navigation");
  const pathname = usePathname();
  const { home, primary, lab } = getNavigationConfig(pathname, patchAnalysisPatch);
  const [mobileSearchOpen, setMobileSearchOpen] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = React.useState(false);
  const [announcementCollapsed, setAnnouncementCollapsed] = React.useState(false);
  const [announcementDetailOpen, setAnnouncementDetailOpen] = React.useState(false);
  const [theme, setTheme] = React.useState<Theme>("light");
  const themePreference = React.useRef<Theme | null>(null);
  const announcementDetailId = React.useId();
  const announcement = t("seasonDataCollectionNotice");
  const announcementDetail = t("seasonDataCollectionNoticeDetail");

  React.useEffect(() => {
    setMobileMenuOpen(false);
    setAnnouncementDetailOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!announcementDetailOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAnnouncementDetailOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [announcementDetailOpen]);

  React.useEffect(() => {
    const syncAnnouncement = () => {
      setAnnouncementCollapsed((currentlyCollapsed) =>
        resolveAnnouncementCollapsed({
          currentlyCollapsed,
          scrollY: window.scrollY,
          hasFocus: false,
        })
      );
    };

    syncAnnouncement();
    window.addEventListener("scroll", syncAnnouncement, { passive: true });

    return () => {
      window.removeEventListener("scroll", syncAnnouncement);
    };
  }, []);

  React.useLayoutEffect(() => {
    const systemThemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const syncTheme = () => {
      const nextTheme = themePreference.current ?? (systemThemeQuery.matches ? "dark" : "light");
      applyTheme(nextTheme);
      setTheme(nextTheme);
    };

    const syncPreference = (event?: StorageEvent) => {
      if (event && event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      try {
        if (event && event.storageArea !== localStorage) return;
        const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
        themePreference.current = storedTheme === "dark" || storedTheme === "light" ? storedTheme : null;
      } catch {
        // Keep the current preference if storage is unavailable.
      }
      syncTheme();
    };

    syncPreference();
    systemThemeQuery.addEventListener("change", syncTheme);
    window.addEventListener("storage", syncPreference);

    return () => {
      systemThemeQuery.removeEventListener("change", syncTheme);
      window.removeEventListener("storage", syncPreference);
    };
  }, []);

  const toggleTheme = () => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    themePreference.current = nextTheme;
    applyTheme(nextTheme);
    setTheme(nextTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // The current tab can still use the new theme.
    }
  };

  React.useEffect(() => {
    const handleFeedbackState = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;
      setIsFeedbackOpen(Boolean(detail?.open));
    };

    window.addEventListener("ergg:feedback-state", handleFeedbackState);
    return () => window.removeEventListener("ergg:feedback-state", handleFeedbackState);
  }, []);

  React.useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <>
      <header
        data-announcement-collapsed={announcementCollapsed ? "true" : "false"}
        className="site-header sticky top-0 z-40"
      >
        <div className="max-lg:[&_button]:min-h-11 max-lg:[&_button]:min-w-11">
          <LocaleRecommendationBanner />
        </div>

        <div className="site-announcement">
          <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-4 lg:px-6">
            <button
              type="button"
              aria-expanded={announcementDetailOpen}
              aria-controls={announcementDetailId}
              className="site-announcement__trigger flex w-full cursor-pointer items-center gap-2.5 text-left"
              onClick={() => setAnnouncementDetailOpen((prev) => !prev)}
            >
              <span className="site-announcement__badge inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-tight">
                <span aria-hidden="true" className="site-announcement__dot size-1.5 rounded-full" />
                {t("seasonDataCollectionNoticeBadge")}
              </span>
              <span
                className="site-announcement__summary min-w-0 flex-1 truncate text-[13px] font-medium"
                title={announcement}
              >
                {announcement}
              </span>
              <span className="site-announcement__toggle inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors">
                <span>
                  {announcementDetailOpen
                    ? t("seasonDataCollectionNoticeLess")
                    : t("seasonDataCollectionNoticeMore")}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`size-3.5 transition-transform duration-150 ${
                    announcementDetailOpen ? "rotate-180" : ""
                  }`}
                />
              </span>
            </button>
          </div>
          {announcementDetailOpen ? (
            <div id={announcementDetailId} className="site-announcement__detail">
              <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-3 py-3.5 sm:px-4 lg:px-6">
                <p className="site-announcement__detail-intro text-[13px] leading-relaxed">
                  {announcementDetail}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="site-announcement__item flex items-start gap-2.5 rounded-lg px-3 py-2.5">
                    <span className="site-announcement__item-badge site-announcement__item-badge--primary shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold">
                      {t("seasonDataCollectionNoticeItem1Badge")}
                    </span>
                    <p className="site-announcement__item-body text-[13px] leading-snug">
                      {t("seasonDataCollectionNoticeItem1Body")}
                    </p>
                  </div>
                  <div className="site-announcement__item flex items-start gap-2.5 rounded-lg px-3 py-2.5">
                    <span className="site-announcement__item-badge site-announcement__item-badge--upcoming shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold">
                      {t("seasonDataCollectionNoticeItem2Badge")}
                    </span>
                    <p className="site-announcement__item-body text-[13px] leading-snug">
                      {t("seasonDataCollectionNoticeItem2Body")}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-4 lg:px-6">
          <div className="site-header__bar flex items-center gap-2 lg:gap-6 xl:gap-8">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={mobileMenuOpen ? t("closeMenu") : t("openMenu")}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation-drawer"
              onClick={() => {
                setMobileSearchOpen(false);
                setMobileMenuOpen((prev) => !prev);
              }}
              className="site-header-utility shrink-0 lg:hidden"
            >
              {mobileMenuOpen ? (
                <X aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
              ) : (
                <Menu aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
              )}
            </Button>

            <IntentPrefetchLink
              href={home.href}
              aria-label={t("logoTitle")}
              title={t("logoTitle")}
              className="site-wordmark flex min-h-11 min-w-11 shrink-0 items-center gap-2"
            >
              <Image
                src="/brand/ergg-mark.svg"
                alt=""
                width={36}
                height={36}
                className="site-brand-mark h-9 w-9 shrink-0"
                priority
              />
              <div className="min-w-0 max-[359px]:hidden">
                <p className="site-wordmark__title whitespace-nowrap text-[1.05rem] font-bold">
                  {t("logoTitle")}
                </p>
              </div>
            </IntentPrefetchLink>

            <nav
              aria-label={tNav("ariaMain")}
              className="site-navigation hidden shrink-0 items-center gap-5 lg:flex xl:gap-6"
            >
              {primary.map(({ href, labelKey, isActive }) => (
                <IntentPrefetchLink
                  key={href}
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className="site-navigation__link"
                >
                  {tNav(labelKey)}
                </IntentPrefetchLink>
              ))}
              <LabNavigation key={pathname} links={lab} />
            </nav>

            <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
              <div className="mr-2 hidden w-48 min-w-24 lg:block">
                <CharacterSearchCombobox inputClassName="site-header-search__field" />
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={mobileSearchOpen ? t("closeSearch") : t("openSearch")}
                aria-expanded={mobileSearchOpen}
                aria-controls="mobile-character-search"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setMobileSearchOpen((prev) => !prev);
                }}
                className="site-header-utility shrink-0 lg:hidden"
              >
                {mobileSearchOpen ? (
                  <X aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
                ) : (
                  <Search aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
                )}
              </Button>

              <LanguageSwitcher variant="ghost" />

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? t("switchToLightTheme") : t("switchToDarkTheme")}
                aria-pressed={theme === "dark"}
                title={theme === "dark" ? t("switchToLightTheme") : t("switchToDarkTheme")}
                className="site-header-utility hidden shrink-0 sm:inline-flex"
              >
                {theme === "dark" ? (
                  <Sun aria-hidden="true" className="size-[18px]" strokeWidth={2} />
                ) : (
                  <Moon aria-hidden="true" className="size-[18px]" strokeWidth={2} />
                )}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  window.dispatchEvent(new Event("ergg:feedback-toggle"));
                }}
                aria-controls="feedback-panel"
                aria-expanded={isFeedbackOpen}
                aria-pressed={isFeedbackOpen}
                aria-label={tNav("feedback")}
                title={tNav("feedback")}
                className="site-header-utility hidden shrink-0 lg:inline-flex"
              >
                <MessageSquarePlus aria-hidden="true" className="size-[18px]" strokeWidth={2} />
              </Button>
            </div>
          </div>

          <div id="mobile-character-search" hidden={!mobileSearchOpen} className="pb-3 lg:hidden">
            {mobileSearchOpen && (
              <CharacterSearchCombobox
                className="max-w-none"
                inputClassName="site-header-search__field"
              />
            )}
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[100] lg:hidden">
          <button
            type="button"
            aria-label={t("closeMenu")}
            className="mobile-navigation-backdrop absolute inset-0"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            id="mobile-navigation-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={t("mobileMenu")}
            className="mobile-navigation-drawer absolute inset-y-0 left-0 flex h-dvh w-[min(21rem,calc(100vw-2rem))] max-w-full flex-col overflow-hidden border-r border-[var(--color-border)] bg-[var(--color-surface)]"
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("closeMenu")}
              onClick={() => setMobileMenuOpen(false)}
              className="site-header-utility absolute right-3 top-3 z-10"
            >
              <X aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
            </Button>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <Navigation
                currentPatch={currentPatch}
                links={{ home, primary, lab }}
                isFeedbackOpen={isFeedbackOpen}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </div>
            <div className="border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-4">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <LanguageSwitcher />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggleTheme}
                  aria-label={theme === "dark" ? t("switchToLightTheme") : t("switchToDarkTheme")}
                  aria-pressed={theme === "dark"}
                  title={theme === "dark" ? t("switchToLightTheme") : t("switchToDarkTheme")}
                  className="site-header-utility shrink-0"
                >
                  {theme === "dark" ? (
                    <Sun aria-hidden="true" className="size-[18px]" strokeWidth={2} />
                  ) : (
                    <Moon aria-hidden="true" className="size-[18px]" strokeWidth={2} />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
