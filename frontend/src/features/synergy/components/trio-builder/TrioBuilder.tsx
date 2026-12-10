"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Check,
  ChevronDown,
  Layers3,
  Link2,
  LoaderCircle,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ADSENSE_SLOT_RESERVATIONS,
  ADSENSE_SLOTS,
  canRenderAdSlot,
} from "@/features/ads/components/adsenseConfig";
import { AdSlot } from "@/features/ads/components/AdSlot";
import { useTraitNames } from "@/features/character/hooks/useTraitNames";
import {
  getCharacterMiniWebpUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { getWeaponGroupImageUrl, resolveWeaponName } from "@/features/character/lib/weaponMap";
import {
  buildTeamAssignments,
  loadTeamMetrics,
  normalizePools,
  pickKey,
  sortTeamAssignments,
  type PoolPick,
  type TeamAssignment,
  type TeamMetrics,
  type TeamPools,
  type TeamSort,
} from "@/features/synergy/lib/trioBuilder";
import { TRIO_BUCKET_PATCH } from "@/features/synergy/lib/trioStaticBuckets";
import { useL10n } from "@/shared/providers/L10nProvider";
import { WeaponIcon } from "@/shared/ui/WeaponIcon";
import { CompositionResultsSkeleton } from "../CompositionResultsSkeleton";
import { getFallbackMap, SORT_OPTIONS } from "../constants";
import { RecommendationNavigation } from "../RecommendationNavigation";
import { useTapGuard } from "../synergy-detail/useTapGuard";
import { getAllCharWeaponItems } from "../synergy-detail/WeaponAllySelector";
import { matchesChosungSearch } from "../utils";
import styles from "./TrioBuilder.module.css";
import { TrioBuilderResultCard } from "./TrioBuilderResultCard";

const STORAGE_KEY = "ermeta:trio-builder:v1";
const ITEMS = getAllCharWeaponItems();
const PLAYERS = ["A", "B", "C"] as const;
const EMPTY: TeamPools = [[], [], []];
const METRICS = [
  ["winRate", "winRate"],
  ["averageRP", "rp"],
  ["totalGames", "games"],
  ["averageRank", "averageRank"],
] as const;
const SORTS = ["tierScore", ...SORT_OPTIONS.map(({ value }) => value)] as const;
const PICKER_CELL_WIDTH = 64;
const PICKER_GAP = 4;
const PICKER_ROW_HEIGHT = 84;
const RESULT_ROW_HEIGHT = 78;

interface PoolPickOption {
  pick: PoolPick;
  name: string;
  weapon: string;
  label: string;
  searchLabel: string;
}

function matchesPoolQuery(item: PoolPickOption, query: string) {
  return matchesChosungSearch(item.name, query) || item.searchLabel.includes(query);
}

function PickPortrait({ pick, size = 36 }: { pick: PoolPick; size?: 26 | 36 }) {
  const icon = getWeaponGroupImageUrl(pick.weaponCode);
  return (
    <span className={styles.portrait}>
      <Image src={getCharacterMiniWebpUrl(pick.charCode)} alt="" width={size} height={size} />
      {icon && (
        <span className={`weapon-icon-backdrop ${styles.weapon}`}>
          <WeaponIcon src={icon} size={18} />
        </span>
      )}
    </span>
  );
}

function PoolOption({
  item: { pick, name, weapon, label },
  selected,
  onToggle,
}: {
  item: PoolPickOption;
  selected: boolean;
  onToggle: (pick: PoolPick) => void;
}) {
  const tapGuard = useTapGuard(() => onToggle(pick));

  return (
    <button
      type="button"
      {...tapGuard}
      aria-pressed={selected}
      aria-label={label}
      title={label}
      onClick={(event) => {
        if (event.detail === 0) onToggle(pick);
      }}
    >
      <PickPortrait pick={pick} />
      {selected && <Check className={styles.pickCheck} size={12} aria-hidden="true" />}
      <span>{name}</span>
      <small>{weapon || "—"}</small>
    </button>
  );
}

function PoolEditor({
  player,
  pool,
  expanded,
  onToggle,
  onChange,
}: {
  player: string;
  pool: PoolPick[];
  expanded: boolean;
  onToggle: () => void;
  onChange: (pool: PoolPick[]) => void;
}) {
  "use no memo";
  const t = useTranslations("trioBuilder");
  const { l10n } = useL10n();
  const [search, setSearch] = useState("");
  const [columns, setColumns] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const name = (p: PoolPick) => resolveCharacterName(p.charCode, l10n, getFallbackMap());
  const label = (p: PoolPick) =>
    `${name(p)}${p.weaponCode ? ` · ${resolveWeaponName(p.weaponCode, l10n)}` : ""}`;
  const selected = new Set(pool.map(pickKey));
  const options = useMemo(
    () =>
      expanded
        ? ITEMS.map((pick) => {
            const name = resolveCharacterName(pick.charCode, l10n, getFallbackMap());
            const weapon = pick.weaponCode ? resolveWeaponName(pick.weaponCode, l10n) : "";
            const label = weapon ? `${name} · ${weapon}` : name;
            return { pick, name, weapon, label, searchLabel: label.toLowerCase() };
          })
        : [],
    [expanded, l10n]
  );
  const deferredSearch = useDeferredValue(search);
  const filtered = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return query ? options.filter((item) => matchesPoolQuery(item, query)) : options;
  }, [deferredSearch, options]);
  // eslint-disable-next-line react-hooks/incompatible-library -- This component opts out of memoization to read the current virtual range.
  const picker = useVirtualizer({
    count: Math.ceil(filtered.length / columns),
    getScrollElement: () => scrollRef.current,
    estimateSize: () => PICKER_ROW_HEIGHT,
    overscan: 2,
    enabled: expanded,
  });

  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const updateColumns = () => {
      setColumns(
        Math.max(
          1,
          Math.floor((scroll.clientWidth + PICKER_GAP) / (PICKER_CELL_WIDTH + PICKER_GAP))
        )
      );
    };
    updateColumns();
    const observer = new ResizeObserver(updateColumns);
    observer.observe(scroll);
    return () => observer.disconnect();
  }, [expanded]);

  useLayoutEffect(() => {
    picker.scrollToOffset(0);
  }, [deferredSearch, expanded, picker]);

  const toggle = (pick: PoolPick) =>
    onChange(
      selected.has(pickKey(pick))
        ? pool.filter((p) => pickKey(p) !== pickKey(pick))
        : [...pool, { charCode: pick.charCode, weaponCode: pick.weaponCode }]
    );
  return (
    <section className={styles.pool} aria-label={t("player", { player })}>
      <div className={styles.poolHeading}>
        <h3>
          <span className={styles.playerTag} aria-hidden="true">
            {player}
          </span>
          {t("player", { player })}
          <span className={styles.poolCount}>{pool.length}</span>
        </h3>
        <button
          className={styles.clearButton}
          type="button"
          onClick={() => onChange([])}
          disabled={!pool.length}
        >
          <RotateCcw size={12} aria-hidden="true" />
          {t("clear")}
        </button>
      </div>
      <div className={styles.chips}>
        {pool.length ? (
          pool.map((p) => (
            <button
              key={pickKey(p)}
              type="button"
              onClick={() => toggle(p)}
              aria-label={t("remove", { name: label(p) })}
              title={label(p)}
            >
              <PickPortrait pick={p} size={26} />
              <span className={styles.chipLabel}>{label(p)}</span>
              <X className={styles.chipRemove} size={12} aria-hidden="true" />
            </button>
          ))
        ) : (
          <p>
            <Plus size={16} aria-hidden="true" />
            {t("emptyPool")}
          </p>
        )}
      </div>
      <button
        ref={editRef}
        type="button"
        className={styles.editButton}
        aria-expanded={expanded}
        aria-controls={`trio-picker-${player}`}
        onClick={onToggle}
      >
        <Plus size={14} aria-hidden="true" />
        <span>{t(expanded ? "close" : "edit")}</span>
        <ChevronDown className={styles.expandIcon} size={14} aria-hidden="true" />
      </button>
      <div
        id={`trio-picker-${player}`}
        className={styles.pickerPanel}
        hidden={!expanded}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (search) setSearch("");
          else {
            onToggle();
            editRef.current?.focus();
          }
        }}
      >
        {expanded && (
          <>
            <label className={styles.searchField}>
              <Search size={14} aria-hidden="true" />
              <span className="sr-only">{t("search", { player })}</span>
              <input
                className={styles.search}
                placeholder={t("search", { player })}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  const query = search.trim().toLowerCase();
                  if (!query) return;
                  const first =
                    search === deferredSearch
                      ? filtered[0]
                      : options.find((item) => matchesPoolQuery(item, query));
                  if (!first) return;
                  event.preventDefault();
                  toggle(first.pick);
                  setSearch("");
                }}
              />
            </label>
            <div className={styles.picker} ref={scrollRef}>
              <div className={styles.virtualList} style={{ height: picker.getTotalSize() }}>
                {picker.getVirtualItems().map((row) => (
                  <div
                    key={row.key}
                    className={styles.pickerRow}
                    style={{
                      gridTemplateColumns: `repeat(${columns}, minmax(0, ${PICKER_CELL_WIDTH}px))`,
                      height: row.size,
                      transform: `translateY(${row.start}px)`,
                    }}
                  >
                    {filtered.slice(row.index * columns, (row.index + 1) * columns).map((item) => (
                      <PoolOption
                        key={pickKey(item.pick)}
                        item={item}
                        selected={selected.has(pickKey(item.pick))}
                        onToggle={toggle}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
            {!filtered.length && <p className={styles.noSearch}>{t("noSearch")}</p>}
          </>
        )}
      </div>
    </section>
  );
}

function PanelHeading({ step, id, title }: { step: number; id: string; title: string }) {
  return (
    <header className={`home-section-header ${styles.panelHeading}`}>
      <span aria-hidden="true">{step}</span>
      <h2 id={id}>{title}</h2>
    </header>
  );
}

const TrioResultsTable = memo(function TrioResultsTable({
  rows,
  recorded,
  sort,
  onSortChange,
}: {
  rows: TeamAssignment[];
  recorded: number;
  sort: TeamSort;
  onSortChange: (sort: TeamSort) => void;
}) {
  "use no memo";
  const t = useTranslations("trioBuilder");
  const metricT = useTranslations("synergyComboCard");
  const resultsT = useTranslations("synergyResults");
  const { l10n } = useL10n();
  const traitNames = useTraitNames(l10n);
  const getCharName = useCallback(
    (code: number) => resolveCharacterName(code, l10n, getFallbackMap()),
    [l10n]
  );
  const getWeaponName = useCallback((code: number) => resolveWeaponName(code, l10n), [l10n]);
  const getTraitName = useCallback((code: number) => traitNames[code] ?? null, [traitNames]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const getItemKey = useCallback((index: number) => rows[index]!.key, [rows]);
  // eslint-disable-next-line react-hooks/incompatible-library -- This component opts out of memoization to read the current virtual range.
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    getItemKey,
    estimateSize: () => RESULT_ROW_HEIGHT,
    scrollMargin,
    overscan: 4,
  });

  useLayoutEffect(() => {
    const heading = headingRef.current;
    if (!heading) return;
    const measure = () => setScrollMargin(heading.offsetHeight);
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(heading);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    virtualizer.scrollToOffset(0);
  }, [sort, virtualizer]);

  return (
    <div
      ref={scrollRef}
      className={`composition-comparison-scroll ${styles.comparisonScroll}`}
      data-sort-by={sort}
      role="region"
      aria-label={t("results")}
      tabIndex={0}
    >
      <div ref={headingRef} className="composition-comparison-heading">
        <span className="composition-comparison-heading__identity">A · B · C</span>
        {METRICS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={sort === key}
            data-active={sort === key || undefined}
            data-sort-metric={key}
            onClick={() => onSortChange(key)}
            aria-label={resultsT("sortMetricAria", { metric: metricT(label) })}
          >
            {metricT(label)}
            {sort === key ? (key === "averageRank" ? " ↑" : " ↓") : ""}
          </button>
        ))}
        <span aria-hidden="true" />
      </div>
      <div
        className="composition-comparison-list relative"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((item) => {
          const row = rows[item.index]!;
          return (
            <div
              key={item.key}
              data-index={item.index}
              data-testid="trio-assignment"
              ref={virtualizer.measureElement}
              className={styles.virtualResult}
              style={{
                transform: `translateY(${item.start - scrollMargin}px)`,
              }}
            >
              <TrioBuilderResultCard
                row={row}
                rank={item.index + 1}
                getCharName={getCharName}
                getWeaponName={getWeaponName}
                getTraitName={getTraitName}
              />
            </div>
          );
        })}
      </div>
      <div className={styles.resultsFooter}>
        <p role="status">{t("count", { count: rows.length, recorded })}</p>
        <p>{t("source", { patch: TRIO_BUCKET_PATCH })}</p>
      </div>
    </div>
  );
});

export function TrioBuilder() {
  const t = useTranslations("trioBuilder");
  const resultsT = useTranslations("synergyResults");
  const [pools, setPools] = useState<TeamPools>(EMPTY);
  const [expandedPlayer, setExpandedPlayer] = useState<(typeof PLAYERS)[number] | null>(null);
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<{
    pools: TeamPools;
    metrics: Map<string, TeamMetrics>;
  } | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [sort, setSort] = useState<TeamSort>("tierScore");
  const resultSort = useDeferredValue(sort);
  const [copied, setCopied] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const query = new URLSearchParams(window.location.search).get("pools");
        const saved = query ?? localStorage.getItem(STORAGE_KEY);
        if (saved) setPools(normalizePools(JSON.parse(saved), ITEMS));
      } catch {
        /* Invalid or unavailable storage leaves editable empty pools. */
      }
      setReady(true);
    });
    return () => {
      cancelAnimationFrame(frame);
      controller.current?.abort();
    };
  }, []);
  const update = (index: number, pool: PoolPick[]) => {
    controller.current?.abort();
    const next = pools.map((p, i) => (i === index ? pool : p)) as TeamPools;
    setPools(next);
    setResult(null);
    setStatus("idle");
    setCopied(false);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* Storage may be disabled. */
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("pools");
    window.history.replaceState(null, "", url);
  };
  const generate = async () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setStatus("loading");
    setResult(null);
    try {
      const metrics = await loadTeamMetrics(pools, request.signal);
      if (!request.signal.aborted) {
        setResult({ pools, metrics });
        setStatus("idle");
      }
    } catch {
      if (!request.signal.aborted) {
        request.abort();
        setStatus("error");
      }
    }
  };
  const assignments = useMemo(
    () => (result ? buildTeamAssignments(result.pools, result.metrics) : []),
    [result]
  );
  const rows = useMemo(
    () => sortTeamAssignments(assignments, resultSort),
    [assignments, resultSort]
  );
  const recorded = useMemo(() => assignments.filter((row) => row.metrics).length, [assignments]);
  const share = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set("pools", JSON.stringify(pools));
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
    } catch {
      setCopied(false);
      window.prompt(t("copyLink"), url.toString());
    }
  };
  return (
    <div className={`page-shell composition-studio flex flex-col ${styles.shell}`}>
      <RecommendationNavigation active="trio" />
      <section className={styles.intro}>
        <h1>{t("title")}</h1>
        <p>{t("description")}</p>
        <p className={styles.note}>{t("rules")}</p>
      </section>
      {canRenderAdSlot(ADSENSE_SLOTS.synergyDetail) ? (
        <AdSlot
          slot={ADSENSE_SLOTS.synergyDetail}
          slotName="trio_builder_top"
          className={`dashboard-panel px-3 py-2.5 sm:px-4 ${styles.ad}`}
          reservation={ADSENSE_SLOT_RESERVATIONS.contentHorizontal}
        />
      ) : null}
      <div className={styles.workbench}>
        <section className={`dashboard-panel ${styles.panel}`} aria-labelledby="trio-pools-title">
          <PanelHeading step={1} id="trio-pools-title" title={t("poolsTitle")} />
          <div className={styles.pools}>
            {PLAYERS.map((player, i) => (
              <PoolEditor
                key={player}
                player={player}
                pool={pools[i]!}
                expanded={expandedPlayer === player}
                onToggle={() =>
                  setExpandedPlayer((current) => (current === player ? null : player))
                }
                onChange={(p) => update(i, p)}
              />
            ))}
          </div>
          <div className={styles.actions}>
            <button
              className={styles.primary}
              type="button"
              aria-busy={status === "loading"}
              disabled={!ready || pools.some((p) => !p.length) || status === "loading"}
              onClick={generate}
            >
              {status === "loading" ? (
                <LoaderCircle className={styles.spinner} size={16} aria-hidden="true" />
              ) : (
                <Layers3 size={16} aria-hidden="true" />
              )}
              {t(status === "loading" ? "loading" : "generate")}
            </button>
            <button
              type="button"
              data-copied={copied || undefined}
              disabled={pools.every((p) => !p.length)}
              onClick={share}
            >
              {copied ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Link2 size={14} aria-hidden="true" />
              )}
              {t(copied ? "copied" : "share")}
            </button>
            <span>
              <Check size={12} aria-hidden="true" />
              {t("saved")}
            </span>
          </div>
        </section>
        <section className={`dashboard-panel ${styles.panel}`} aria-labelledby="trio-results-title">
          <PanelHeading step={2} id="trio-results-title" title={t("results")} />
          <div className={styles.sort} role="group" aria-label={t("sort")}>
            {SORTS.map((key) => (
              <button
                key={key}
                type="button"
                className="dashboard-tab"
                aria-pressed={sort === key}
                data-active={sort === key || undefined}
                onClick={() => setSort(key)}
              >
                {resultsT(`sort.${key}`)}
              </button>
            ))}
          </div>
          <div className={styles.resultsBody} data-testid="trio-results-body">
            {status === "loading" ? (
              <div className={styles.skeleton}>
                <CompositionResultsSkeleton />
              </div>
            ) : rows.length ? (
              <TrioResultsTable
                rows={rows}
                recorded={recorded}
                sort={resultSort}
                onSortChange={setSort}
              />
            ) : (
              <>
                <p className={styles.status} data-state={status} role="status">
                  {t(status === "error" ? "error" : result ? "noCombinations" : "start")}
                </p>
                {result && (
                  <p className={styles.resultsFooter}>
                    {t("source", { patch: TRIO_BUCKET_PATCH })}
                  </p>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
