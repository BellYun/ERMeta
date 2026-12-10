"use client";

import { AlertCircle, Check, Loader2 } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import * as React from "react";
import type { CharacterLabBuild } from "@/features/character/lib/characterAnalysisData";
import {
  loadSnapshotTraitPresets,
  type TraitPresetStats,
} from "@/features/character/lib/characterBuildSnapshot";
import { hasTraitIcon } from "@/features/character/lib/traitCodes";
import { getWeaponGroupImageUrl, resolveWeaponName } from "@/features/character/lib/weaponMap";
import { useL10n } from "@/shared/providers/L10nProvider";
import { WeaponIcon } from "@/shared/ui/WeaponIcon";
import styles from "./BuildPresetTabs.module.css";
import type { RecommendationStatus } from "./PreGameSkillMatrix";

interface BuildPresetTabsProps {
  builds: CharacterLabBuild[];
  selectedWeapon?: number | null;
  availableWeapons?: Array<{
    code: number;
    name: string;
    pickRate?: number;
    iconUrl?: string | null;
  }>;
  onSelectWeapon?: (weapon: number) => void;
  selectedTrait: number | null;
  onSelect: (trait: number) => void;
  stats: TraitPresetStats[] | null;
  status: RecommendationStatus;
  disabled?: boolean;
}

interface TraitPreset {
  traitCode: number;
  traitName: string;
  sampleGames: number;
  metric?: TraitPresetStats;
}

/** Snapshot shares are authoritative; lab data supplies names or a request-failure fallback. */
export function getVisibleTraitPresets(
  builds: CharacterLabBuild[],
  stats: TraitPresetStats[] | null
): TraitPreset[] {
  if (stats?.length) {
    return [...stats]
      .sort((a, b) => b.pickRate - a.pickRate || b.totalGames - a.totalGames)
      .filter((metric, index) => index === 0 || metric.pickRate >= 10)
      .map((metric) => ({
        traitCode: metric.mainCore,
        traitName: builds.find((build) => build.traitCode === metric.mainCore)?.traitName ?? "",
        sampleGames: metric.totalGames,
        metric,
      }));
  }
  return [...builds]
    .sort((a, b) => b.sampleGames - a.sampleGames)
    .filter(
      (build, index, sorted) =>
        sorted.findIndex((entry) => entry.traitCode === build.traitCode) === index
    )
    .slice(0, 2);
}

/** Independent radio groups keep weapon and trait filters available while scrolling. */
export function BuildPresetTabs({
  builds,
  selectedWeapon = null,
  availableWeapons,
  onSelectWeapon,
  selectedTrait,
  onSelect,
  stats,
  status,
  disabled = false,
}: BuildPresetTabsProps) {
  const t = useTranslations("characterRebuild");
  const weaponT = useTranslations("characterHeader");
  const { l10n } = useL10n();
  const weapons = React.useMemo<NonNullable<BuildPresetTabsProps["availableWeapons"]>>(
    () =>
      availableWeapons?.length
        ? availableWeapons
        : selectedWeapon != null
          ? [{ code: selectedWeapon, name: resolveWeaponName(selectedWeapon, l10n) }]
          : [],
    [availableWeapons, selectedWeapon, l10n]
  );
  const activeWeapon = weapons.some((weapon) => weapon.code === selectedWeapon)
    ? selectedWeapon
    : (weapons[0]?.code ?? null);
  const root = React.useRef<HTMLDivElement>(null);
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const weaponRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  React.useEffect(() => {
    const header = document.querySelector(".site-header");
    const bar = root.current;
    if (!header || !bar) return;
    const measure = () => {
      bar.style.setProperty(
        "--analysis-header-height",
        `${header.getBoundingClientRect().height}px`
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    measure();
    return () => observer.disconnect();
  }, []);

  const visibleBuilds = React.useMemo(() => getVisibleTraitPresets(builds, stats), [builds, stats]);
  const activeTrait = visibleBuilds.some((build) => build.traitCode === selectedTrait)
    ? selectedTrait
    : (visibleBuilds[0]?.traitCode ?? null);

  React.useEffect(() => {
    for (const buttons of [refs.current, weaponRefs.current]) {
      const selected = buttons.find((button) => button?.getAttribute("aria-checked") === "true");
      const list = selected?.parentElement;
      if (!selected || !list) continue;
      const option = selected.getBoundingClientRect();
      const viewport = list.getBoundingClientRect();
      // Reveal only along the strip; never move the document when a filter changes.
      const left =
        option.left < viewport.left
          ? option.left - viewport.left
          : option.right > viewport.right
            ? option.right - viewport.right
            : 0;
      if (left) list.scrollBy({ left, behavior: "instant" });
    }
  }, [activeTrait, visibleBuilds, activeWeapon, weapons]);

  return (
    <div ref={root} className={styles.presets}>
      <div className={styles.heading}>
        {weapons.length > 0 && (
          <div
            role={weapons.length > 1 ? "radiogroup" : "group"}
            aria-label={weaponT("weaponSelectorAria")}
            className={styles.weaponList}
          >
            {weapons.map((weapon, index) => {
              const icon = weapon.iconUrl ?? getWeaponGroupImageUrl(weapon.code);
              const name = weapon.name || resolveWeaponName(weapon.code, l10n);
              const content = (
                <>
                  {icon &&
                    (weapon.iconUrl ? (
                      <Image src={icon} alt="" width={20} height={20} />
                    ) : (
                      <WeaponIcon src={icon} size={20} />
                    ))}
                  <span>{name}</span>
                  <span className={styles.weaponShare} title={t("pickRate")}>
                    {weapon.pickRate == null ? "—" : `${weapon.pickRate.toFixed(1)}%`}
                  </span>
                </>
              );
              return weapons.length === 1 ? (
                <span key={weapon.code} className={styles.weaponBadge}>
                  {content}
                </span>
              ) : (
                <button
                  key={weapon.code}
                  ref={(element) => {
                    weaponRefs.current[index] = element;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={activeWeapon === weapon.code}
                  tabIndex={activeWeapon === weapon.code ? 0 : -1}
                  disabled={disabled || !onSelectWeapon}
                  data-voc-action="character_analysis_weapon"
                  className={styles.weaponOption}
                  onClick={() => onSelectWeapon?.(weapon.code)}
                  onKeyDown={(event) => {
                    let next: number;
                    switch (event.key) {
                      case "ArrowRight":
                      case "ArrowDown":
                        next = (index + 1) % weapons.length;
                        break;
                      case "ArrowLeft":
                      case "ArrowUp":
                        next = (index - 1 + weapons.length) % weapons.length;
                        break;
                      case "Home":
                        next = 0;
                        break;
                      case "End":
                        next = weapons.length - 1;
                        break;
                      default:
                        return;
                    }
                    event.preventDefault();
                    onSelectWeapon?.(weapons[next].code);
                    weaponRefs.current[next]?.focus({ preventScroll: true });
                  }}
                >
                  {content}
                </button>
              );
            })}
          </div>
        )}
        {status === "loading" && <Loader2 size={14} aria-hidden="true" />}
      </div>
      <div
        role="radiogroup"
        aria-label={t("coreTraitAria")}
        aria-busy={status === "loading"}
        className={styles.list}
      >
        {visibleBuilds.map((build, index) => {
          const metric = build.metric;
          const selected = activeTrait === build.traitCode;
          const name =
            l10n.get(`Trait/Name/${build.traitCode}`) ??
            (build.traitName || String(build.traitCode));
          return (
            <button
              key={build.traitCode}
              ref={(element) => {
                refs.current[index] = element;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              disabled={disabled}
              data-state={status === "ready" ? (selected ? "success" : undefined) : status}
              data-voc-action="character_analysis_build_preset"
              className={styles.preset}
              title={`${name} · ${t("samples", {
                count: (metric?.totalGames ?? build.sampleGames).toLocaleString(),
              })}`}
              onClick={() => onSelect(build.traitCode)}
              onKeyDown={(event) => {
                let next: number;
                switch (event.key) {
                  case "ArrowRight":
                  case "ArrowDown":
                    next = (index + 1) % visibleBuilds.length;
                    break;
                  case "ArrowLeft":
                  case "ArrowUp":
                    next = (index - 1 + visibleBuilds.length) % visibleBuilds.length;
                    break;
                  case "Home":
                    next = 0;
                    break;
                  case "End":
                    next = visibleBuilds.length - 1;
                    break;
                  default:
                    return;
                }
                event.preventDefault();
                onSelect(visibleBuilds[next].traitCode);
                refs.current[next]?.focus({ preventScroll: true });
              }}
            >
              <Check size={14} className={styles.check} aria-hidden="true" />
              {hasTraitIcon(build.traitCode) && (
                <Image
                  src={`/TraitSkill/TraitSkillIcon_${build.traitCode}.png`}
                  alt=""
                  width={24}
                  height={24}
                  className={`game-icon-art ${styles.traitIcon}`}
                />
              )}
              <strong>{name}</strong>
              <span className={styles.metrics}>
                <span title={t("pickRate")}>
                  {t("pickRate")} {metric == null ? "—" : `${metric.pickRate.toFixed(1)}%`}
                </span>
                <span aria-hidden="true"> · </span>
                {t("winRate")} {metric == null ? "—" : `${metric.winRate.toFixed(1)}%`}
              </span>
            </button>
          );
        })}
      </div>
      {status === "ready" && visibleBuilds.length === 0 && (
        <p className={styles.heading}>{t("summary.traitsUnavailable")}</p>
      )}
      {status === "error" && (
        <p className={styles.error} role="status">
          <AlertCircle size={14} aria-hidden="true" />
          {t("buildPresetsError")}
        </p>
      )}
    </div>
  );
}

/** Scope responses so a patch/tier/weapon change cannot expose stale preset statistics. */
export function useTraitPresetStats({
  characterCode,
  patchVersion,
  tier,
  bestWeapon,
}: {
  characterCode: number;
  patchVersion: string | null;
  tier: string;
  bestWeapon: number | null;
}) {
  const scope = `${characterCode}:${patchVersion}:${tier}:${bestWeapon}`;
  const initialStatus: RecommendationStatus =
    patchVersion && bestWeapon != null ? "loading" : "ready";
  const [state, setState] = React.useState<{
    scope: string;
    stats: TraitPresetStats[] | null;
    status: RecommendationStatus;
  }>({ scope, stats: null, status: initialStatus });

  React.useEffect(() => {
    if (!patchVersion || bestWeapon == null) return;
    const controller = new AbortController();
    void loadSnapshotTraitPresets(
      { characterCode, patchVersion, tier, bestWeapon },
      controller.signal
    ).then(
      (stats) => {
        if (!controller.signal.aborted) setState({ scope, stats, status: "ready" });
      },
      () => {
        if (!controller.signal.aborted) setState({ scope, stats: null, status: "error" });
      }
    );
    return () => controller.abort();
  }, [characterCode, patchVersion, tier, bestWeapon, scope]);

  return state.scope === scope ? state : { scope, stats: null, status: initialStatus };
}
