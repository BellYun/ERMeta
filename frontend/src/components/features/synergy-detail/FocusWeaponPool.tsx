"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { Check, X, Search, ChevronDown, ChevronUp } from "lucide-react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { useL10n } from "@/components/L10nProvider";
import { WeaponIcon } from "@/components/ui/WeaponIcon";
import { useFocusCharWeapons } from "@/hooks/useFocusCharWeapons";
import { analytics } from "@/lib/analytics";
import { getCharacterMiniWebpUrl, resolveCharacterName } from "@/lib/characterMap";
import { cn } from "@/lib/utils";
import { getWeaponGroupImageUrl, resolveWeaponName } from "@/lib/weaponMap";
import { getFallbackMap } from "../synergy/constants";
import { matchesChosungSearch } from "../synergy/utils";
import { useTapGuard } from "./useTapGuard";
import { getAllCharWeaponItems, type CharWeaponItem } from "./WeaponAllySelector";

const CELL_MIN_WIDTH = 72;
const ROW_HEIGHT = 72;

const FocusCell = React.memo(function FocusCell({
  item,
  charName,
  selected,
  onSelect,
}: {
  item: CharWeaponItem;
  charName: string;
  selected: boolean;
  onSelect: (charCode: number, weaponCode: number) => void;
}) {
  const { l10n } = useL10n();
  const localizedWeaponLabel = item.weaponCode > 0 ? resolveWeaponName(item.weaponCode, l10n) : "";
  const weaponIconUrl = getWeaponGroupImageUrl(item.weaponCode);
  // 가상화 그리드 안의 셀 — onPointerUp 만 두면 스크롤 도중 우연 트리거됨.
  const activate = React.useCallback(
    () => onSelect(item.charCode, item.weaponCode),
    [item.charCode, item.weaponCode, onSelect]
  );
  const tapGuard = useTapGuard(activate);
  return (
    <button
      type="button"
      {...tapGuard}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate();
        }
      }}
      aria-pressed={selected}
      data-focus-option
      title={localizedWeaponLabel ? `${charName} (${localizedWeaponLabel})` : charName}
      style={{ touchAction: "manipulation" }}
      className={cn(
        "relative flex flex-col items-center gap-1 rounded-md px-1 py-2 touch-manipulation",
        selected
          ? "bg-[var(--studio-accent-soft)] outline outline-2 -outline-offset-2 outline-[var(--studio-accent)]"
          : "hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-2)]/80"
      )}
    >
      {selected && (
        <span
          className="absolute right-1 top-1 z-20 grid h-5 w-5 place-items-center rounded-full bg-[var(--studio-accent)] text-[var(--color-accent-ink)]"
          aria-hidden="true"
        >
          <Check className="h-3.5 w-3.5" strokeWidth={3} />
        </span>
      )}
      <div className="relative h-10 w-10">
        <span
          className={cn(
            "relative block h-full w-full overflow-hidden rounded-md bg-[var(--color-border)]",
            selected && "outline outline-2 outline-[var(--studio-accent)]"
          )}
        >
          <Image
            src={getCharacterMiniWebpUrl(item.charCode)}
            alt={charName}
            fill
            className="object-cover"
            sizes="40px"
          />
        </span>
        {weaponIconUrl ? (
          <span className="weapon-icon-backdrop absolute -bottom-1 -right-1 z-10 grid h-5 w-5 place-items-center rounded-full border shadow-sm">
            <WeaponIcon src={weaponIconUrl} size={16} className="h-4 w-4 object-contain" />
          </span>
        ) : null}
      </div>
      <span
        className={cn(
          "w-full truncate text-center text-[11.5px] font-semibold",
          selected ? "text-[var(--color-foreground)]" : "text-[var(--color-foreground)]/92"
        )}
      >
        {charName}
      </span>
      {localizedWeaponLabel && (
        <span
          className={cn(
            "w-full truncate text-center text-[10px] font-medium",
            selected ? "text-[var(--color-foreground)]" : "text-[var(--color-muted-foreground)]"
          )}
        >
          {localizedWeaponLabel}
        </span>
      )}
    </button>
  );
});

export function FocusWeaponPool() {
  const { l10n } = useL10n();
  const t = useTranslations("focusWeaponPool");
  const { focusCharWeapons, setFocusCharWeapons, toggleFocus } = useFocusCharWeapons();
  const searchParams = useSearchParams();
  const [isExpanded, setIsExpanded] = React.useState(
    () => searchParams.get("focusPool") === "open"
  );
  const [search, setSearch] = React.useState("");
  const parentRef = React.useRef<HTMLDivElement>(null);
  const [columns, setColumns] = React.useState(4);

  const getCharName = React.useCallback(
    (code: number) => resolveCharacterName(code, l10n, getFallbackMap()),
    [l10n]
  );

  const deferredSearch = React.useDeferredValue(search);
  const filteredItems = React.useMemo(() => {
    const items = getAllCharWeaponItems();
    if (!deferredSearch.trim()) return items;
    const q = deferredSearch.trim().toLowerCase();
    return items.filter((item) => {
      const name = getCharName(item.charCode) ?? "";
      const localizedWeapon =
        item.weaponCode > 0 ? resolveWeaponName(item.weaponCode, l10n).toLowerCase() : "";
      return (
        matchesChosungSearch(name, q) ||
        (item.weaponLabel ?? "").toLowerCase().includes(q) ||
        localizedWeapon.includes(q)
      );
    });
  }, [deferredSearch, getCharName, l10n]);

  const isSelected = React.useCallback(
    (item: CharWeaponItem) =>
      focusCharWeapons.some(
        (f) => f.charCode === item.charCode && f.weaponCode === item.weaponCode
      ),
    [focusCharWeapons]
  );

  const handleToggleFocus = React.useCallback(
    (charCode: number, weaponCode: number) => {
      const isAlreadySelected = focusCharWeapons.some(
        (item) => item.charCode === charCode && item.weaponCode === weaponCode
      );
      toggleFocus(charCode, weaponCode);

      if (!isAlreadySelected && focusCharWeapons.length === 0) {
        analytics.focusCharacterPoolRegistered({
          source: "synergy_detail",
          characterCode: charCode,
          weaponCode,
          poolSize: 1,
        });
      }
    },
    [focusCharWeapons, toggleFocus]
  );

  const hasFilteredItems = filteredItems.length > 0;
  React.useEffect(() => {
    if (!isExpanded) return;
    const el = parentRef.current;
    if (!el) return;

    const update = () => {
      const width = el.clientWidth;
      setColumns(Math.max(1, Math.floor(width / CELL_MIN_WIDTH)));
    };

    update();
    const observer = new ResizeObserver(() => update());
    observer.observe(el);
    return () => observer.disconnect();
  }, [isExpanded, hasFilteredItems]);

  const rowCount = Math.ceil(filteredItems.length / columns);
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 3,
  });

  React.useLayoutEffect(() => {
    virtualizer.scrollToOffset(0);
  }, [virtualizer, deferredSearch]);

  const resolveLabel = (f: { charCode: number; weaponCode: number }) => {
    const name = getCharName(f.charCode);
    if (f.weaponCode > 0) {
      const weapon = resolveWeaponName(f.weaponCode, l10n);
      return `${name} (${weapon})`;
    }
    return `${name} (${t("allWeapons")})`;
  };

  // div[role=button] 헤더에 페이지 스크롤 도중 우연 트리거가 일어나지 않도록 가드 적용.
  // (.omc/touch-delay-jscontention-2026-04-15.md — 페이지 전체 스크롤에서도 동일 패턴 발생)
  const toggleExpanded = React.useCallback(() => setIsExpanded((prev) => !prev), []);
  const headerTapGuard = useTapGuard(toggleExpanded);

  return (
    <div className="focus-weapon-pool overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]">
      {/* 접이식 헤더 — button 중첩 방지를 위해 div+role 사용 */}
      <div
        role="button"
        tabIndex={0}
        {...headerTapGuard}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleExpanded();
          }
        }}
        aria-expanded={isExpanded}
        aria-controls={isExpanded ? "focus-weapon-pool-options" : undefined}
        style={{ touchAction: "manipulation" }}
        className="focus-weapon-pool__toggle flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 px-3 hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)]"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="composition-studio__section-number" aria-hidden="true">
            1
          </span>
          <h2 className="text-sm font-bold text-[var(--color-foreground)]">{t("title")}</h2>
          <span className="focus-weapon-pool__count inline-flex shrink-0 items-center gap-1 rounded border border-[var(--color-border)] bg-[var(--color-surface-2)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-muted-foreground)]">
            <Check className="h-3 w-3" aria-hidden="true" />
            {t("count", { count: focusCharWeapons.length })}
          </span>
          {focusCharWeapons.length === 0 && (
            <span className="hidden text-xs font-medium text-[var(--color-muted-foreground)] sm:inline">
              {t("hint")}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {focusCharWeapons.length > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setFocusCharWeapons([]);
              }}
              onTouchEnd={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[11px] font-medium text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-foreground)] active:text-[var(--color-foreground)]"
            >
              {t("reset")}
            </button>
          )}
          {isExpanded ? (
            <ChevronUp className="h-4 w-4 text-[var(--color-muted-foreground)]" strokeWidth={2.4} />
          ) : (
            <ChevronDown
              className="h-4 w-4 text-[var(--color-muted-foreground)]"
              strokeWidth={2.4}
            />
          )}
        </div>
      </div>

      {/* 검색·스크롤 중에도 현재 선택한 실험체와 무기를 확인할 수 있는 목록 */}
      {focusCharWeapons.length > 0 && (
        <div className="px-4 pb-3 flex flex-wrap gap-1.5">
          {focusCharWeapons.map((f) => (
            <button
              key={`${f.charCode}-${f.weaponCode}`}
              type="button"
              title={resolveLabel(f)}
              onClick={() => handleToggleFocus(f.charCode, f.weaponCode)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)]"
            >
              <span className="relative h-4 w-4 shrink-0 overflow-hidden rounded ring-1 ring-[var(--color-border)]">
                <Image
                  src={getCharacterMiniWebpUrl(f.charCode)}
                  alt={getCharName(f.charCode)}
                  fill
                  className="object-cover"
                  sizes="16px"
                />
              </span>
              <span>{resolveLabel(f)}</span>
              <X
                className="h-3 w-3 shrink-0 text-[var(--color-muted-foreground)]"
                strokeWidth={2.6}
              />
            </button>
          ))}
        </div>
      )}

      {/* 펼친 상태: 검색 + 가상화 그리드 */}
      {isExpanded && (
        <div id="focus-weapon-pool-options" className="border-t border-[var(--color-border)] p-3">
          <div className="relative mb-2">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchPlaceholder")}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] py-2 pl-8 pr-8 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:border-[var(--color-border-light)] focus:outline-none"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] active:text-[var(--color-foreground)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {filteredItems.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--color-muted-foreground)]">
              {t("noResults")}
            </p>
          ) : (
            <div
              ref={parentRef}
              className="overflow-y-auto pr-0.5"
              style={{ maxHeight: "340px", touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}
            >
              <div
                style={{
                  height: virtualizer.getTotalSize(),
                  position: "relative",
                  width: "100%",
                }}
              >
                {virtualizer.getVirtualItems().map((virtualRow) => {
                  const startIndex = virtualRow.index * columns;
                  const rowItems = filteredItems.slice(startIndex, startIndex + columns);
                  return (
                    <div
                      key={virtualRow.key}
                      data-index={virtualRow.index}
                      ref={virtualizer.measureElement}
                      style={{
                        position: "absolute",
                        top: 0,
                        transform: `translateY(${virtualRow.start}px)`,
                        width: "100%",
                        display: "grid",
                        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                        gap: "4px",
                      }}
                    >
                      {rowItems.map((item) => (
                        <FocusCell
                          key={`${item.charCode}-${item.weaponCode}`}
                          item={item}
                          charName={getCharName(item.charCode)}
                          selected={isSelected(item)}
                          onSelect={handleToggleFocus}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
