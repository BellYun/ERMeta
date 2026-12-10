"use client";

import "./ally-picker.css";

import { useVirtualizer } from "@tanstack/react-virtual";
import { Check, ChevronDown, X, Search } from "lucide-react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import characterBestWeapons from "@/../const/characterBestWeapons.json";
import {
  resolveCharacterName,
  getCharacterMiniWebpUrl,
} from "@/features/character/lib/characterMap";
import { getWeaponGroupImageUrl, resolveWeaponName } from "@/features/character/lib/weaponMap";
import { analytics } from "@/shared/lib/analytics";
import { isMobileDevice } from "@/shared/lib/device";
import { recordFeedbackBreadcrumb, setFeedbackContextState } from "@/shared/lib/feedbackContext";
import { cn } from "@/shared/lib/utils";
import { useL10n } from "@/shared/providers/L10nProvider";
import { WeaponIcon } from "@/shared/ui/WeaponIcon";
import { getFallbackMap, EXCLUDED_CHARACTER_CODES } from "../constants";
import { SlotEmpty } from "../SlotEmpty";
import { matchesChosungSearch } from "../utils";
import {
  type AllySelection,
  type AllySelectionPair,
  buildSynergyFunnelContext,
  useSynergyDetailSelection,
  useSynergyDetailSelectionStoreApi,
} from "./SynergyDetailSelectionStore";
import { useTapGuard } from "./useTapGuard";

export { parseAllyFromParams } from "./SynergyDetailSelectionStore";
export type { AllySelection } from "./SynergyDetailSelectionStore";

// ─── 데이터 ──────────────────────────────────────────────────────────────────

const weaponData = characterBestWeapons as Record<
  string,
  { weaponCode: number; label: string; isDefault: boolean }[]
>;

export interface CharWeaponItem {
  charCode: number;
  weaponCode: number;
  weaponLabel: string;
}

/** 무기 분류하지 않는 실험체 (알렉스 등) */
const SINGLE_ENTRY_CHARS = new Set([27]);

/**
 * 실험체+무기 플랫 리스트 (가나다순, 기본무기 우선)
 * Iter6: eager 모듈-로드 시 계산으로 전환 — 첫 렌더에서 localeCompare가 블로킹하던 문제 제거.
 * dynamic import의 fallback(skeleton)이 이미 노출된 구간에 정렬을 끝내두므로
 * React 첫 렌더가 빨라져 탭 interactive-ready 시점이 앞당겨진다.
 */
function buildAllCharWeaponItems(): CharWeaponItem[] {
  const items: CharWeaponItem[] = [];
  const sortedCodes = Array.from(getFallbackMap().keys())
    .filter((code) => !EXCLUDED_CHARACTER_CODES.has(code))
    .sort((a, b) =>
      (getFallbackMap().get(a) ?? "").localeCompare(getFallbackMap().get(b) ?? "", "ko")
    );

  for (const charCode of sortedCodes) {
    const weapons = weaponData[String(charCode)];
    if (SINGLE_ENTRY_CHARS.has(charCode) || !weapons || weapons.length === 0) {
      items.push({ charCode, weaponCode: 0, weaponLabel: "" });
      continue;
    }
    const sorted = weapons
      .filter((weapon) => Number.isInteger(weapon.weaponCode) && weapon.weaponCode > 0)
      .sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
    for (const w of sorted) {
      items.push({ charCode, weaponCode: w.weaponCode, weaponLabel: w.label });
    }
  }
  return items;
}

const ALL_CHAR_WEAPON_ITEMS: CharWeaponItem[] = buildAllCharWeaponItems();

export function getAllCharWeaponItems(): CharWeaponItem[] {
  return ALL_CHAR_WEAPON_ITEMS;
}

// ─── 타입 ──────────────────────────────────────────────────────────────────

/**
 * 선택 토글 로직 — 컴포넌트 외부에서 테스트 가능한 순수 함수.
 * 입력: 현재 ally1/ally2 + 탭된 item
 * 출력: 다음 [ally1, ally2] 또는 null(변경 없음)
 */
export function computeNextAllies(
  ally1: AllySelection | null,
  ally2: AllySelection | null,
  item: CharWeaponItem,
  replaceSlot?: 0 | 1 | null
): [AllySelection | null, AllySelection | null] | null {
  const targetCode = item.weaponCode;
  const sel: AllySelection = { charCode: item.charCode, weaponCode: targetCode || null };
  if (replaceSlot != null) {
    const current = replaceSlot === 0 ? ally1 : ally2;
    const other = replaceSlot === 0 ? ally2 : ally1;
    if (other?.charCode === item.charCode) return null;
    if (current?.charCode === item.charCode && (current.weaponCode ?? 0) === targetCode) {
      return null;
    }
    return replaceSlot === 0 ? [sel, ally2] : [ally1, sel];
  }

  const alreadySelected =
    (ally1?.charCode === item.charCode && (ally1.weaponCode ?? 0) === targetCode) ||
    (ally2?.charCode === item.charCode && (ally2.weaponCode ?? 0) === targetCode);

  // 이미 선택된 것이면 제거
  if (alreadySelected) {
    if (ally1 && ally1.charCode === item.charCode) return [ally2, null];
    if (ally2 && ally2.charCode === item.charCode) return [ally1, null];
    return null;
  }

  const count = (ally1 ? 1 : 0) + (ally2 ? 1 : 0);
  if (count >= 2) return null;

  if (!ally1) return [sel, null];
  return [ally1, sel];
}

// ─── 셀 ──────────────────────────────────────────────────────────────────

const CELL_MIN_WIDTH = 64;
const CELL_GAP = 4;
const ROW_HEIGHT = 84;

const CharWeaponCell = React.memo(function CharWeaponCell({
  item,
  charName,
  selected,
  disabled,
  onSelect,
}: {
  item: CharWeaponItem;
  charName: string;
  selected: boolean;
  disabled: boolean;
  onSelect: (item: CharWeaponItem) => void;
}) {
  // pointer 단계 처리로 onClick frame 에 묶여 있던 React 커밋을 앞당김.
  // 실측 원인은 Safari 고유 dispatch 지연(≤16ms)이 아니라 onClick 프레임으로 밀린 커밋 비용이며
  // 격리 실험은 .omc/touch-delay-jscontention-2026-04-15.md 참조.
  // useTapGuard: pointermove 누적 SLOP 가드 (가상화 스크롤 도중 우연 트리거 차단).
  const activate = React.useCallback(() => {
    if (disabled) return;
    onSelect(item);
  }, [disabled, item, onSelect]);
  const tapGuard = useTapGuard(activate);
  const { l10n } = useL10n();
  const localizedWeaponLabel = item.weaponCode > 0 ? resolveWeaponName(item.weaponCode, l10n) : "";
  const weaponIconUrl = getWeaponGroupImageUrl(item.weaponCode);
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
      disabled={disabled}
      aria-pressed={selected}
      title={localizedWeaponLabel ? `${charName} (${localizedWeaponLabel})` : charName}
      data-voc-action="synergy_detail_ally_select"
      data-voc-code={item.charCode}
      data-voc-weapon-code={item.weaponCode}
      style={{ touchAction: "manipulation" }}
      className={cn(
        "ally-picker-option",
        disabled
          ? "opacity-25 cursor-not-allowed"
          : selected
            ? "bg-[var(--color-surface)] outline outline-1 outline-[var(--color-border-light)]"
            : "hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-2)]/80"
      )}
    >
      <div className="relative">
        <span
          className={cn(
            "relative block h-full w-full overflow-hidden rounded-md bg-[var(--color-border)]",
            selected && "outline outline-1 outline-[var(--color-border-light)]"
          )}
        >
          <Image
            src={getCharacterMiniWebpUrl(item.charCode)}
            alt={charName}
            fill
            className="object-cover"
            sizes="44px"
          />
        </span>
        {weaponIconUrl ? (
          <span className="weapon-icon-backdrop absolute -bottom-1 -right-1 z-10 grid h-5 w-5 place-items-center rounded-full border shadow-sm">
            <WeaponIcon src={weaponIconUrl} size={16} className="h-4 w-4 object-contain" />
          </span>
        ) : null}
      </div>
      <span className="ally-picker-option__text">
        <span>{charName}</span>
        {localizedWeaponLabel && <span>{localizedWeaponLabel}</span>}
      </span>
      {selected && <Check className="ally-picker-option__check" aria-hidden="true" />}
    </button>
  );
});

// ─── 메인 컴포넌트 ──────────────────────────────────────────────────────────

export function WeaponAllySelector({
  collapsibleOnMobile = false,
}: {
  collapsibleOnMobile?: boolean;
}) {
  "use no memo";
  const { l10n } = useL10n();
  const t = useTranslations("weaponAllySelector");
  const pathname = usePathname();
  const locale = useLocale();
  const [search, setSearch] = React.useState("");
  const searchRef = React.useRef<HTMLInputElement>(null);
  const parentRef = React.useRef<HTMLDivElement>(null);
  const [columns, setColumns] = React.useState(4);

  const getCharName = React.useCallback(
    (code: number) => resolveCharacterName(code, l10n, getFallbackMap()),
    [l10n]
  );

  const selectionStore = useSynergyDetailSelectionStoreApi();
  const allyPair = useSynergyDetailSelection((state) => state.allies);
  const [ally1, ally2] = allyPair;
  const candidatesId = React.useId();
  const [mobilePickerOverride, setMobilePickerOverride] = React.useState<{
    allies: AllySelectionPair;
    open: boolean;
  } | null>(null);
  // A new selection (including URL restores and resets) gets its own default.
  const mobilePickerOpen =
    mobilePickerOverride?.allies === allyPair ? mobilePickerOverride.open : !ally1 || !ally2;
  const [replacement, setReplacement] = React.useState<{
    slot: 0 | 1;
    allies: AllySelectionPair;
  } | null>(null);
  const activeReplacement = replacement?.allies === allyPair ? replacement : null;
  const replacingSlot = activeReplacement?.slot ?? null;
  const analyticsEnabled = useSynergyDetailSelection((state) => state.analyticsEnabled);
  const pendingUrlSelectionRef = React.useRef<AllySelectionPair | null>(null);
  const urlSyncFrameRef = React.useRef<number | null>(null);
  const urlSyncTimerRef = React.useRef<number | null>(null);

  const selectedAllies = React.useMemo(
    () => [ally1, ally2].filter(Boolean) as AllySelection[],
    [ally1, ally2]
  );
  const deferredDisabledAllies = React.useDeferredValue(selectedAllies);

  const updateUrl = React.useCallback(
    (a1: AllySelection | null, a2: AllySelection | null) => {
      const params = new URLSearchParams(window.location.search);
      ["ally1", "w1", "ally2", "w2", "a", "b"].forEach((key) => params.delete(key));
      if (a1) {
        params.set("ally1", String(a1.charCode));
        if (a1.weaponCode) params.set("w1", String(a1.weaponCode));
      }
      if (a2) {
        params.set("ally2", String(a2.charCode));
        if (a2.weaponCode) params.set("w2", String(a2.weaponCode));
      }
      const newUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
      window.history.replaceState(null, "", `${newUrl}${window.location.hash}`);
    },
    [pathname]
  );

  const scheduleUrlUpdate = React.useCallback(
    (next: AllySelectionPair) => {
      pendingUrlSelectionRef.current = next;
      if (urlSyncFrameRef.current !== null || urlSyncTimerRef.current !== null) return;

      // Next.js가 history.replaceState를 감싸 searchParams 갱신을 예약하므로,
      // pointerup 안에서 호출하면 선택 feedback의 paint까지 같은 interaction에 묶인다.
      // 첫 선택 paint가 끝난 뒤 별도 task에서 최신 pair 한 건만 URL에 반영한다.
      urlSyncFrameRef.current = window.requestAnimationFrame(() => {
        urlSyncFrameRef.current = null;
        urlSyncTimerRef.current = window.setTimeout(() => {
          urlSyncTimerRef.current = null;
          const pending = pendingUrlSelectionRef.current;
          pendingUrlSelectionRef.current = null;
          if (pending) updateUrl(pending[0], pending[1]);
        }, 0);
      });
    },
    [updateUrl]
  );

  React.useEffect(
    () => () => {
      if (urlSyncFrameRef.current !== null) {
        window.cancelAnimationFrame(urlSyncFrameRef.current);
      }
      if (urlSyncTimerRef.current !== null) {
        window.clearTimeout(urlSyncTimerRef.current);
      }
    },
    []
  );

  const isSelected = React.useCallback(
    (item: CharWeaponItem) =>
      selectedAllies.some(
        (a) => a.charCode === item.charCode && (a.weaponCode ?? 0) === item.weaponCode
      ),
    [selectedAllies]
  );

  const isDisabled = React.useCallback(
    (item: CharWeaponItem, allies = deferredDisabledAllies) => {
      if (replacingSlot !== null) {
        return item.charCode === (replacingSlot === 0 ? ally2 : ally1)?.charCode;
      }
      if (isSelected(item)) return false;
      // 같은 실험체의 다른 무기가 이미 선택되어 있으면 disabled
      if (allies.some((a) => a.charCode === item.charCode)) return true;
      return allies.length >= 2;
    },
    [ally1, ally2, deferredDisabledAllies, isSelected, replacingSlot]
  );

  const toggleReplaceSlot = (slot: 0 | 1) => {
    if (replacingSlot === slot) {
      setReplacement(null);
      return;
    }
    setReplacement({ slot, allies: allyPair });
    if (collapsibleOnMobile) setMobilePickerOverride({ allies: allyPair, open: true });
    if (!isMobileDevice() && !window.matchMedia("(pointer: coarse)").matches) {
      searchRef.current?.focus({ preventScroll: true });
    }
  };

  const commitSelection = React.useCallback(
    (next: AllySelectionPair, trackSearchStart = false) => {
      // store action은 두 슬롯을 원자적으로 갱신하고, 다음 연속 탭은 getState()로 최신값을 읽는다.
      selectionStore.getState().setAllies(next, "direct_selection");
      if (trackSearchStart && analyticsEnabled) {
        analytics.synergySearchStarted(buildSynergyFunnelContext(next, "direct_selection"));
      }
      recordFeedbackBreadcrumb({
        type: "state",
        name: "synergy_detail_selection_committed",
        metadata: {
          ally1Code: next[0]?.charCode ?? null,
          ally1WeaponCode: next[0]?.weaponCode ?? null,
          ally2Code: next[1]?.charCode ?? null,
          ally2WeaponCode: next[1]?.weaponCode ?? null,
        },
      });
      // URL은 공유와 복원을 위한 외부 표현이며 선택 UI의 선행 조건이 아니다.
      scheduleUrlUpdate(next);
    },
    [analyticsEnabled, scheduleUrlUpdate, selectionStore]
  );

  const handleSelect = React.useCallback(
    (item: CharWeaponItem) => {
      const allies = selectionStore.getState().allies;
      if (activeReplacement && activeReplacement.allies !== allies) return false;
      const [a1, a2] = allies;
      const currentAlly = allies.find((ally) => ally?.charCode === item.charCode);
      const wasSelected = currentAlly != null && (currentAlly.weaponCode ?? 0) === item.weaponCode;
      if (!activeReplacement && currentAlly && !wasSelected) return false;
      const next = computeNextAllies(a1, a2, item, activeReplacement?.slot);
      if (!next) return false;
      if (activeReplacement) setReplacement(null);
      commitSelection(next, !wasSelected);
      return true;
    },
    [activeReplacement, commitSelection, selectionStore]
  );

  const removeAlly = React.useCallback(
    (charCode: number) => {
      setReplacement(null);
      const [a1, a2] = selectionStore.getState().allies;
      if (a1?.charCode === charCode) commitSelection([a2, null]);
      else if (a2?.charCode === charCode) commitSelection([a1, null]);
    },
    [commitSelection, selectionStore]
  );

  // 검색 필터
  const deferredSearch = React.useDeferredValue(search);
  const matchesQuery = React.useCallback(
    (item: CharWeaponItem, query: string) => {
      const name = getCharName(item.charCode) ?? "";
      const localizedWeapon =
        item.weaponCode > 0 ? resolveWeaponName(item.weaponCode, l10n).toLowerCase() : "";
      return (
        matchesChosungSearch(name, query) ||
        item.weaponLabel.toLowerCase().includes(query) ||
        localizedWeapon.includes(query)
      );
    },
    [getCharName, l10n]
  );
  const filteredItems = React.useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    const items = getAllCharWeaponItems();
    return query ? items.filter((item) => matchesQuery(item, query)) : items;
  }, [deferredSearch, matchesQuery]);

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const query = search.trim().toLowerCase();
    if (!query) return;
    // Enter can arrive before React has rendered the deferred search results.
    const firstSelectableItem =
      search === deferredSearch
        ? filteredItems.find((item) => !isDisabled(item, selectedAllies))
        : getAllCharWeaponItems().find(
            (item) => !isDisabled(item, selectedAllies) && matchesQuery(item, query)
          );
    if (!firstSelectableItem) return;
    event.preventDefault();
    if (handleSelect(firstSelectableItem)) setSearch("");
  };

  const handleEscape = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
    if (event.target === searchRef.current && search) {
      event.preventDefault();
      setSearch("");
    } else if (replacingSlot !== null) {
      event.preventDefault();
      setReplacement(null);
    }
  };

  const trimmedSearch = deferredSearch.trim();
  const searchMode = !trimmedSearch
    ? "empty"
    : /^[ㄱ-ㅎ]+$/.test(trimmedSearch)
      ? "chosung"
      : "text";

  React.useEffect(
    () =>
      setFeedbackContextState("synergy_detail_selection", {
        ally1Code: ally1?.charCode ?? null,
        ally1WeaponCode: ally1?.weaponCode ?? null,
        ally2Code: ally2?.charCode ?? null,
        ally2WeaponCode: ally2?.weaponCode ?? null,
        selectedCount: selectedAllies.length,
        availableItemCount: getAllCharWeaponItems().length,
      }),
    [ally1, ally2, selectedAllies.length]
  );

  React.useEffect(
    () =>
      setFeedbackContextState("synergy_detail_search", {
        searchMode,
        searchLength: trimmedSearch.length,
        hasWhitespace: /\s/.test(deferredSearch),
        resultCount: filteredItems.length,
        firstCharacterCode: filteredItems[0]?.charCode ?? null,
        firstWeaponCode: filteredItems[0]?.weaponCode ?? null,
      }),
    [deferredSearch, filteredItems, searchMode, trimmedSearch.length]
  );

  const hasFilteredItems = filteredItems.length > 0;

  // 그리드 컬럼 계산
  React.useEffect(() => {
    const el = parentRef.current;
    const grid = el?.firstElementChild;
    if (!el || !grid) return;
    const update = () => {
      const { width } = grid.getBoundingClientRect();
      if (width > 0) {
        setColumns(Math.max(1, Math.floor((width + CELL_GAP) / (CELL_MIN_WIDTH + CELL_GAP))));
      }
    };
    update();
    const observer = new ResizeObserver(() => update());
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasFilteredItems]);

  const rowCount = Math.ceil(filteredItems.length / columns);
  // eslint-disable-next-line react-hooks/incompatible-library -- This component opts out of memoization to read the current virtual range.
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    // Rows have a fixed CSS height. Measuring a collapsed row would cache a height of 0.
    estimateSize: () => ROW_HEIGHT,
    overscan: 3,
  });

  React.useLayoutEffect(() => {
    virtualizer.scrollToOffset(0);
  }, [deferredSearch, virtualizer]);

  const resolveWeaponLabel = (a: AllySelection) => {
    if (a.weaponCode == null || a.weaponCode === 0) return t("allWeapons");
    return resolveWeaponName(a.weaponCode, l10n);
  };

  return (
    <div className="ally-picker" onKeyDown={handleEscape}>
      {/* 두 아군 슬롯을 나란히 표시 */}
      <div
        className={cn(
          "ally-picker-selection grid grid-cols-2 gap-2",
          collapsibleOnMobile ? "mb-1 lg:mb-3" : "mb-3"
        )}
      >
        {ally1 ? (
          <SlotWeaponFilled
            code={ally1.charCode}
            weaponCode={ally1.weaponCode}
            name={getCharName(ally1.charCode)}
            weaponName={resolveWeaponLabel(ally1)}
            replacing={replacingSlot === 0}
            onReplace={() => toggleReplaceSlot(0)}
            onRemove={() => removeAlly(ally1.charCode)}
          />
        ) : (
          <SlotEmpty index={0} />
        )}
        {ally2 ? (
          <SlotWeaponFilled
            code={ally2.charCode}
            weaponCode={ally2.weaponCode}
            name={getCharName(ally2.charCode)}
            weaponName={resolveWeaponLabel(ally2)}
            replacing={replacingSlot === 1}
            onReplace={() => toggleReplaceSlot(1)}
            onRemove={() => removeAlly(ally2.charCode)}
          />
        ) : (
          <SlotEmpty index={1} />
        )}
      </div>

      {collapsibleOnMobile && (
        <button
          type="button"
          aria-controls={candidatesId}
          aria-expanded={mobilePickerOpen}
          onClick={() => {
            setMobilePickerOverride({ allies: allyPair, open: !mobilePickerOpen });
            if (mobilePickerOpen) setReplacement(null);
          }}
          className="flex min-h-[34px] w-full items-center justify-between gap-2 rounded-md px-2 text-xs font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-2)] lg:hidden"
        >
          {t(mobilePickerOpen ? "collapseList" : "expandList")}
          <ChevronDown
            className={cn("h-4 w-4 shrink-0", mobilePickerOpen && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      )}

      {/* 검색 + 가상화 그리드 */}
      <div
        id={candidatesId}
        className={cn(
          "ally-picker-candidates",
          collapsibleOnMobile && !mobilePickerOpen && "hidden lg:block"
        )}
      >
        <div className="relative mb-2">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--color-muted-foreground)]" />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder={
              (
                {
                  ko: "이름·무기 검색",
                  en: "Name or weapon",
                  ja: "名前・武器を検索",
                  "zh-Hans": "搜索名称或武器",
                  "zh-Hant": "搜尋名稱或武器",
                } as Record<string, string>
              )[locale] ?? "Name or weapon"
            }
            aria-label={t("searchPlaceholder")}
            data-voc-action="synergy_detail_search"
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] py-2 pl-8 pr-8 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:border-[var(--color-border-light)] focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label={t("clearSearch")}
              data-voc-action="synergy_detail_search_clear"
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
            className="ally-picker-scroll max-h-[340px] overflow-y-auto pr-0.5"
            style={{ touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}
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
                    style={{
                      position: "absolute",
                      top: 0,
                      transform: `translateY(${virtualRow.start}px)`,
                      width: "100%",
                      display: "grid",
                      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                      columnGap: CELL_GAP,
                    }}
                  >
                    {rowItems.map((item) => (
                      <CharWeaponCell
                        key={`${item.charCode}-${item.weaponCode}`}
                        item={item}
                        charName={getCharName(item.charCode)}
                        selected={isSelected(item)}
                        disabled={isDisabled(item)}
                        onSelect={handleSelect}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── 슬롯 (무기 포함) ─────────────────────────────────────────────────────────

function SlotWeaponFilled({
  code,
  weaponCode,
  name,
  weaponName,
  replacing,
  onReplace,
  onRemove,
}: {
  code: number;
  weaponCode: number | null;
  name: string;
  weaponName: string;
  replacing: boolean;
  onReplace: () => void;
  onRemove: () => void;
}) {
  const t = useTranslations("weaponAllySelector");
  const weaponIconUrl = getWeaponGroupImageUrl(weaponCode);
  return (
    <div
      data-ally-character={code}
      data-ally-weapon={weaponCode ?? 0}
      className={cn(
        "ally-picker-slot relative flex min-w-0 w-full items-center gap-2 rounded-md border border-[var(--color-border-light)] bg-[var(--color-surface)]",
        replacing && "ring-2 ring-inset ring-[var(--color-accent)]"
      )}
    >
      <div className="relative shrink-0">
        <span className="relative block h-full w-full overflow-hidden rounded bg-[var(--color-border)] outline outline-1 outline-[var(--color-border)]">
          <Image
            src={getCharacterMiniWebpUrl(code)}
            alt={name}
            fill
            className="object-cover"
            sizes="32px"
          />
        </span>
        {weaponIconUrl ? (
          <span className="weapon-icon-backdrop absolute -bottom-1 -right-1 z-10 grid h-5 w-5 place-items-center rounded-full border shadow-sm">
            <WeaponIcon src={weaponIconUrl} size={16} className="h-4 w-4 object-contain" />
          </span>
        ) : null}
      </div>
      <div className="ally-picker-slot__text flex flex-col flex-1 min-w-0">
        <span className="truncate text-[15px] font-bold text-[var(--color-foreground)]">
          {name}
        </span>
        <span
          className="truncate text-[11.5px] font-semibold text-[var(--color-primary-hover)]"
          title={replacing ? t("replaceHint") : weaponName}
        >
          {replacing ? t("replaceHint") : weaponName}
        </span>
      </div>
      <button
        type="button"
        onClick={onReplace}
        aria-pressed={replacing}
        aria-label={t("replaceAlly", { name })}
        className="absolute inset-0 z-20 cursor-pointer rounded-md"
      />
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
        aria-label={t("removeAlly", { name })}
        data-voc-action="synergy_detail_ally_remove"
        data-voc-code={code}
        data-voc-weapon-code={weaponCode ?? 0}
        className="ally-picker-slot__remove z-30 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-foreground)] active:bg-[var(--color-surface-3)] active:text-[var(--color-foreground)]"
      >
        <X className="h-4 w-4" strokeWidth={2.4} />
      </button>
    </div>
  );
}
