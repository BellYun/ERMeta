"use client";

import { MessageSquarePlus } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { getNavigationConfig } from "@/components/layout/navigationConfig";
import { IntentPrefetchLink } from "@/components/navigation/IntentPrefetchLink";
import { cn } from "@/lib/utils";

type NavigationConfig = ReturnType<typeof getNavigationConfig>;

interface NavigationProps {
  currentPatch: string;
  links: NavigationConfig;
  isFeedbackOpen: boolean;
  onNavigate?: () => void;
}

type NavigationLink =
  | NavigationConfig["home"]
  | NavigationConfig["primary"][number]
  | NavigationConfig["lab"][number];

export function Navigation({ currentPatch, links, isFeedbackOpen, onNavigate }: NavigationProps) {
  const t = useTranslations("navigation");
  const tHeader = useTranslations("header");

  const renderNavigationLink = (link: NavigationLink) => {
    const { href, labelKey, icon: Icon, isActive, badge } = link;
    return (
      <IntentPrefetchLink
        key={href}
        href={href}
        onClick={onNavigate}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "group flex min-h-11 items-center gap-2 whitespace-nowrap rounded-md border px-2 py-2 text-[13px] font-medium transition-colors min-[360px]:gap-3 min-[360px]:px-4 min-[360px]:py-3 min-[360px]:text-sm",
          isActive
            ? "border-[var(--color-border-light)] bg-[var(--color-surface)] text-[var(--color-foreground)]"
            : "border-transparent text-[var(--color-muted-foreground)] hover:border-[var(--color-border)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-foreground)]"
        )}
      >
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded border transition-colors min-[360px]:size-9",
            isActive
              ? "border-[var(--color-border-light)] bg-[var(--color-surface)] text-[var(--color-foreground)]"
              : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted-foreground)] group-hover:text-[var(--color-foreground)]"
          )}
        >
          <Icon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </span>
        <span>{t(labelKey)}</span>
        {badge && (
          <span className="ml-auto text-[9px] font-semibold text-[var(--color-muted-foreground)]">
            {badge}
          </span>
        )}
      </IntentPrefetchLink>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--color-surface)] px-4 py-5">
      <IntentPrefetchLink
        href={links.home.href}
        onClick={onNavigate}
        className="flex items-center gap-3 px-2"
      >
        <Image
          src="/brand/ergg-mark.svg"
          alt=""
          width={44}
          height={44}
          className="site-brand-mark h-11 w-11 shrink-0"
          priority
        />
        <div className="min-w-0">
          <p className="text-[1.25rem] font-bold text-[var(--color-foreground)]">
            {tHeader("logoTitle")}
          </p>
        </div>
      </IntentPrefetchLink>

      <nav aria-label={t("ariaMain")} className="mt-6 flex flex-1 flex-col gap-2">
        {[links.home, ...links.primary].map(renderNavigationLink)}

        <section
          aria-labelledby="mobile-navigation-lab-title"
          className="mt-3 border-t border-[var(--color-border)] pt-4"
        >
          <h2
            id="mobile-navigation-lab-title"
            className="px-4 text-[11px] font-semibold tracking-wide text-[var(--color-muted-foreground)]"
          >
            {t("lab")}
          </h2>
          <div className="mt-2 flex flex-col gap-2">{links.lab.map(renderNavigationLink)}</div>
        </section>

        <div className="mt-auto flex flex-col gap-3 pt-4">
          {currentPatch ? (
            <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[var(--color-foreground)]">
                  {t("patchPanel", { patch: currentPatch })}
                </p>
                <div className="flex items-center gap-1 text-[var(--color-muted-foreground)]">
                  <span className="text-xs">⌄</span>
                  <span className="text-xs">⌃</span>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <span className="h-2 w-2 rounded-full bg-[var(--color-success)]" />
                <span>{t("updateStatus")}</span>
              </div>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              window.dispatchEvent(new Event("ergg:feedback-toggle"));
            }}
            aria-controls="feedback-panel"
            aria-expanded={isFeedbackOpen}
            aria-pressed={isFeedbackOpen}
            className={cn(
              "flex items-center gap-3 rounded-md border px-4 py-3 text-sm font-medium transition-colors",
              isFeedbackOpen
                ? "border-[var(--color-border-light)] bg-[var(--color-surface)] text-[var(--color-foreground)]"
                : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-foreground)] hover:border-[var(--color-border-light)] hover:bg-[var(--color-surface-2)]"
            )}
          >
            <span
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded border transition-colors",
                isFeedbackOpen
                  ? "border-[var(--color-border-light)] bg-[var(--color-surface)] text-[var(--color-foreground)]"
                  : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted-foreground)]"
              )}
            >
              <MessageSquarePlus className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </span>
            <span>{t("feedback")}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
