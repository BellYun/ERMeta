"use client";

import {
  ArrowDownWideNarrow,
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
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ADSENSE_SLOT_RESERVATIONS,
  ADSENSE_SLOTS,
  canRenderAdSlot,
} from "@/components/ads/adsenseConfig";
import { AdSlot } from "@/components/ads/AdSlot";
import { useL10n } from "@/components/L10nProvider";
import { WeaponIcon } from "@/components/ui/WeaponIcon";
import { getCharacterMiniWebpUrl, resolveCharacterName } from "@/lib/characterMap";
import {
  buildTeamAssignments,
  loadTeamMetrics,
  normalizePools,
  pickKey,
  sortTeamAssignments,
  type PoolPick,
  type TeamMetrics,
  type TeamPools,
  type TeamSort,
} from "@/lib/trioBuilder";
import { TRIO_BUCKET_PATCH } from "@/lib/trioStaticBuckets";
import { getWeaponGroupImageUrl, resolveWeaponName } from "@/lib/weaponMap";
import { getFallbackMap } from "../synergy/constants";
import { RecommendationNavigation } from "../synergy/RecommendationNavigation";
import { matchesChosungSearch } from "../synergy/utils";
import { getAllCharWeaponItems } from "../synergy-detail/WeaponAllySelector";
import styles from "./TrioBuilder.module.css";
import { TrioBuilderResultCard } from "./TrioBuilderResultCard";

const STORAGE_KEY = "ermeta:trio-builder:v1";
const ITEMS = getAllCharWeaponItems();
const PLAYERS = ["A", "B", "C"] as const;
const EMPTY: TeamPools = [[], [], []];

function PickPortrait({ pick }: { pick: PoolPick }) {
  const icon = getWeaponGroupImageUrl(pick.weaponCode);
  return (
    <span className={styles.portrait}>
      <Image src={getCharacterMiniWebpUrl(pick.charCode)} alt="" width={36} height={36} />
      {icon && (
        <span className={`weapon-icon-backdrop ${styles.weapon}`}>
          <WeaponIcon src={icon} size={18} />
        </span>
      )}
    </span>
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
  const t = useTranslations("trioBuilder");
  const { l10n } = useL10n();
  const [search, setSearch] = useState("");
  const name = (p: PoolPick) => resolveCharacterName(p.charCode, l10n, getFallbackMap());
  const label = (p: PoolPick) =>
    `${name(p)}${p.weaponCode ? ` · ${resolveWeaponName(p.weaponCode, l10n)}` : ""}`;
  const selected = new Set(pool.map(pickKey));
  const query = search.trim();
  const filtered = expanded
    ? ITEMS.filter(
        (p) =>
          matchesChosungSearch(name(p), query) ||
          label(p).toLowerCase().includes(query.toLowerCase())
      )
    : [];
  const toggle = (pick: PoolPick) =>
    onChange(
      selected.has(pickKey(pick))
        ? pool.filter((p) => pickKey(p) !== pickKey(pick))
        : [...pool, { charCode: pick.charCode, weaponCode: pick.weaponCode }]
    );
  return (
    <section className={styles.pool} aria-label={t("player", { player })}>
      <div className={styles.poolHeading}>
        <h2>
          <span className={styles.playerTag} aria-hidden="true">
            {player}
          </span>
          {t("player", { player })}
          <span className={styles.poolCount}>{pool.length}</span>
        </h2>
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
              <PickPortrait pick={p} />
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
      <div id={`trio-picker-${player}`} className={styles.pickerPanel} hidden={!expanded}>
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
              />
            </label>
            <div className={styles.picker}>
              {filtered.map((p) => (
                <button
                  type="button"
                  key={pickKey(p)}
                  aria-pressed={selected.has(pickKey(p))}
                  aria-label={label(p)}
                  title={label(p)}
                  onClick={() => toggle(p)}
                >
                  <PickPortrait pick={p} />
                  {selected.has(pickKey(p)) && (
                    <Check className={styles.pickCheck} size={12} aria-hidden="true" />
                  )}
                  <span>{name(p)}</span>
                  <small>{p.weaponCode ? resolveWeaponName(p.weaponCode, l10n) : "—"}</small>
                </button>
              ))}
            </div>
            {!filtered.length && <p className={styles.noSearch}>{t("noSearch")}</p>}
          </>
        )}
      </div>
    </section>
  );
}

export function TrioBuilder() {
  const t = useTranslations("trioBuilder");
  const [pools, setPools] = useState<TeamPools>(EMPTY);
  const [expandedPlayer, setExpandedPlayer] = useState<(typeof PLAYERS)[number] | null>(null);
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<{
    pools: TeamPools;
    metrics: Map<string, TeamMetrics>;
  } | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [sort, setSort] = useState<TeamSort>("averageRP");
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
  const rows = useMemo(
    () =>
      result ? sortTeamAssignments(buildTeamAssignments(result.pools, result.metrics), sort) : [],
    [result, sort]
  );
  const recorded = useMemo(() => rows.filter((r) => r.metrics).length, [rows]);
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
    <div className={`page-shell flex flex-col gap-5 ${styles.shell}`}>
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
          className="dashboard-panel px-3 py-2.5 sm:px-4"
          reservation={ADSENSE_SLOT_RESERVATIONS.contentHorizontal}
        />
      ) : null}
      <div className={styles.workbench}>
        <div className={styles.controls}>
          <div className={styles.pools}>
            {PLAYERS.map((player, i) => (
              <PoolEditor
                key={player}
                player={player}
                pool={pools[i]!}
                expanded={expandedPlayer === player}
                onToggle={() => setExpandedPlayer((current) => (current === player ? null : player))}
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
              {copied ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
              {t(copied ? "copied" : "share")}
            </button>
            <span>
              <Check size={12} aria-hidden="true" />
              {t("saved")}
            </span>
          </div>
        </div>
        <section className={styles.results} aria-label={t("results")}>
          <div className={styles.toolbar}>
            <h2>{t("results")}</h2>
            {result && (
              <label>
                <ArrowDownWideNarrow size={14} aria-hidden="true" />
                {t("sort")}
                <select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as TeamSort);
                  }}
                >
                  {(["averageRP", "winRate", "totalGames", "averageRank"] as const).map((key) => (
                    <option key={key} value={key}>
                      {t(key)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className={styles.status} data-state={status} role="status" aria-live="polite">
            {status === "error"
              ? t("error")
              : status === "loading"
                ? t("loading")
                : !result
                  ? t("start")
                  : t("count", { count: rows.length, recorded })}
          </div>
          {result && (
            <>
              <p className={styles.note}>{t("source", { patch: TRIO_BUCKET_PATCH })}</p>
              {!rows.length ? (
                <p>{t("noCombinations")}</p>
              ) : (
                <>
                  <div className={styles.comparison}>
                    <div
                      className={styles.comparisonScroll}
                      data-sort-by={sort}
                      role="region"
                      aria-label={t("results")}
                      tabIndex={0}
                    >
                      <div className={styles.comparisonHeading}>
                        <span className={styles.comparisonIdentity}>A · B · C</span>
                        {(["winRate", "averageRP", "totalGames", "averageRank"] as const).map((key) => (
                          <button
                            key={key}
                            type="button"
                            aria-pressed={sort === key}
                            data-active={sort === key || undefined}
                            onClick={() => {
                              setSort(key);
                            }}
                          >
                            {t(key)}
                            {sort === key && <ChevronDown size={12} aria-hidden="true" />}
                          </button>
                        ))}
                      </div>
                      {rows.map((row, i) => (
                        <TrioBuilderResultCard key={row.key} row={row} rank={i + 1} />
                      ))}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
