"use client";

import { Search } from "lucide-react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import characterBestWeapons from "@/../const/characterBestWeapons.json";
import {
  buildFallbackMap,
  getCharacterMiniWebpUrl,
  getCharacterName,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { resolveWeaponName } from "@/features/character/lib/weaponMap";
import { analytics } from "@/shared/lib/analytics";
import { stripRouteLocaleFromPathname, withCurrentRouteLocale } from "@/shared/lib/localizedPath";
import { cn } from "@/shared/lib/utils";
import { useL10n } from "@/shared/providers/L10nProvider";
import { WeaponIconSprite } from "@/shared/ui/WeaponIconSprite";
import { CHARACTER_CODES } from "./constants";

const FALLBACK_MAP = buildFallbackMap();
const CHARACTER_WEAPONS = characterBestWeapons as Record<string, { weaponCode: number }[]>;

interface SearchOption {
  code: number;
  weaponCode?: number;
}

function getOptionKey({ code, weaponCode }: SearchOption): string {
  return `${code}-${weaponCode ?? "character"}`;
}

const CHOSUNG = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const CHOSUNG_SET = new Set(CHOSUNG);

function getChosung(str: string): string {
  return [...str]
    .map((ch) => {
      const code = ch.charCodeAt(0) - 0xac00;
      if (code < 0 || code > 11171) return ch;
      return CHOSUNG[Math.floor(code / 588)];
    })
    .join("");
}

function isChosungOnly(str: string): boolean {
  return [...str].every((ch) => CHOSUNG_SET.has(ch));
}

function matchesQuery(name: string, query: string): boolean {
  if (isChosungOnly(query)) {
    return getChosung(name).includes(query);
  }
  return name.toLocaleLowerCase().includes(query.toLocaleLowerCase());
}

interface CharacterSearchComboboxProps {
  currentCode?: number | null;
  scroll?: boolean;
  searchByWeapon?: boolean;
  className?: string;
  inputClassName?: string;
}

export function CharacterSearchCombobox({
  currentCode,
  scroll = true,
  searchByWeapon = false,
  className,
  inputClassName,
}: CharacterSearchComboboxProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { l10n } = useL10n();
  const t = useTranslations("characterPicker");
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [highlightIndex, setHighlightIndex] = React.useState(-1);
  const listboxId = React.useId();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  const routeCharacterCode = React.useMemo(() => {
    const match = stripRouteLocaleFromPathname(pathname).match(/^\/character\/(\d+)/);
    return match ? Number(match[1]) : null;
  }, [pathname]);

  const activeCode = currentCode ?? routeCharacterCode;

  const getDisplayName = React.useCallback(
    (code: number) => resolveCharacterName(code, l10n, FALLBACK_MAP),
    [l10n]
  );

  const sortedCodes = React.useMemo(
    () => [...CHARACTER_CODES].sort((a, b) => getDisplayName(a).localeCompare(getDisplayName(b))),
    [getDisplayName]
  );

  const filtered = React.useMemo<SearchOption[]>(() => {
    const trimmed = query.trim();
    return sortedCodes.flatMap((code): SearchOption[] => {
      if (!trimmed || matchesQuery(getDisplayName(code), trimmed)) return [{ code }];
      if (!searchByWeapon) return [];
      return (CHARACTER_WEAPONS[String(code)] ?? [])
        .filter(({ weaponCode }) => matchesQuery(resolveWeaponName(weaponCode, l10n), trimmed))
        .map(({ weaponCode }) => ({ code, weaponCode }));
    });
  }, [getDisplayName, l10n, query, searchByWeapon, sortedCodes]);

  const select = React.useCallback(
    ({ code, weaponCode }: SearchOption) => {
      setQuery("");
      setOpen(false);
      setHighlightIndex(-1);
      inputRef.current?.blur();
      const route = `/character/${code}${weaponCode ? `?weapon=${weaponCode}` : ""}`;
      router.push(withCurrentRouteLocale(pathname, route), { scroll });
      analytics.characterViewed(code, getCharacterName(code));
    },
    [pathname, router, scroll]
  );

  React.useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setHighlightIndex(-1);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  React.useEffect(() => {
    if (highlightIndex < 0 || !listRef.current) return;
    const element = listRef.current.children[highlightIndex] as HTMLElement | undefined;
    element?.scrollIntoView({ block: "nearest" });
  }, [highlightIndex]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!open && event.key !== "Escape") {
      setOpen(true);
    }

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (filtered.length > 0) {
          setHighlightIndex((prev) => (prev < filtered.length - 1 ? prev + 1 : 0));
        }
        break;
      case "ArrowUp":
        event.preventDefault();
        if (filtered.length > 0) {
          setHighlightIndex((prev) => (prev > 0 ? prev - 1 : filtered.length - 1));
        }
        break;
      case "Enter":
        event.preventDefault();
        if (highlightIndex >= 0 && filtered[highlightIndex]) {
          select(filtered[highlightIndex]);
        } else if (filtered.length === 1) {
          select(filtered[0]);
        }
        break;
      case "Escape":
        setOpen(false);
        setHighlightIndex(-1);
        inputRef.current?.blur();
        break;
    }
  };

  return (
    <div ref={containerRef} className={cn("relative w-full max-w-[420px]", className)}>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={
            open && highlightIndex >= 0 && filtered[highlightIndex] !== undefined
              ? `${listboxId}-option-${getOptionKey(filtered[highlightIndex])}`
              : undefined
          }
          aria-autocomplete="list"
          aria-label={t(searchByWeapon ? "withWeapons.searchAria" : "searchAria")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setHighlightIndex(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={t(searchByWeapon ? "withWeapons.placeholder" : "placeholder")}
          className={cn(
            "w-full rounded-md border bg-[var(--color-surface)] py-2.5 pl-10 pr-4 text-sm text-[var(--color-foreground)] sm:py-3",
            "placeholder:text-[var(--color-muted-foreground)]",
            "outline-none",
            open
              ? "rounded-b-[0px] border-[var(--color-border-light)] ring-1 ring-[var(--color-border-light)]"
              : "border-[var(--color-border)] hover:border-[var(--color-border-light)]",
            inputClassName
          )}
        />
      </div>

      {open && (
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={t(searchByWeapon ? "withWeapons.listAria" : "listAria")}
          className="absolute right-0 top-full z-50 max-h-[70vh] w-full overflow-y-auto rounded-b-lg border border-t-0 border-[var(--color-border)] bg-[var(--color-surface)] sm:max-h-[320px]"
        >
          {filtered.length === 0 ? (
            <div
              className="px-4 py-6 text-center text-xs text-[var(--color-muted-foreground)]"
              role="status"
            >
              {t(searchByWeapon ? "withWeapons.noResults" : "noResults")}
            </div>
          ) : (
            filtered.map((option, index) => (
              <button
                key={getOptionKey(option)}
                id={`${listboxId}-option-${getOptionKey(option)}`}
                role="option"
                aria-selected={option.code === activeCode}
                onMouseDown={(event) => {
                  event.preventDefault();
                  select(option);
                }}
                onMouseEnter={() => setHighlightIndex(index)}
                className={cn(
                  "flex min-h-[48px] w-full items-center gap-3 px-3 py-2.5 text-left text-sm sm:min-h-0 sm:py-2",
                  option.code === activeCode && "bg-[var(--color-surface-2)]",
                  highlightIndex === index
                    ? "bg-[var(--color-surface-2)] text-[var(--color-foreground)]"
                    : "text-[var(--color-foreground)] hover:bg-[var(--color-surface-2)]"
                )}
              >
                <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-md bg-[var(--color-surface-2)]">
                  <Image
                    src={getCharacterMiniWebpUrl(option.code)}
                    alt={getDisplayName(option.code)}
                    fill
                    className="object-cover"
                    sizes="32px"
                    unoptimized
                  />
                </div>
                <span
                  className={cn(
                    "font-medium",
                    option.code === activeCode && "text-[var(--color-foreground)]"
                  )}
                >
                  {getDisplayName(option.code)}
                </span>
                {option.weaponCode && (
                  <span className="ml-auto flex items-center gap-1 text-xs text-[var(--color-muted-foreground)]">
                    <WeaponIconSprite code={option.weaponCode} />
                    {resolveWeaponName(option.weaponCode, l10n)}
                  </span>
                )}
                {option.code === activeCode && (
                  <span className="ml-auto text-[10px] font-medium text-[var(--color-muted-foreground)]">
                    {t("current")}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
