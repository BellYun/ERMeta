"use client";

import { BarChart2, BarChart3, ChevronDown, FileText, Users } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import * as React from "react";
import characterBestWeapons from "@/../const/characterBestWeapons.json";
import type { CharacterStatsResponse } from "@/app/api/character/stats/[characterCode]/route";
import groupEnrichmentJson from "@/data/lab-12-1-group-enrichment.json";
import { isVisibleStatsPatchVersion } from "@/data/patch-notes";
import { useBuildCompositions } from "@/features/character/hooks/useBuildCompositions";
import {
  replaceTierFilterQuery,
  useTierFilterQuery,
} from "@/features/character/hooks/useTierFilterQuery";
import type {
  CharacterLabBuild,
  CharacterLabData,
  TacticalSkillItem,
} from "@/features/character/lib/characterAnalysisData";
import { getCharacterMiniWebpUrl, getCharacterName } from "@/features/character/lib/characterMap";
import {
  type CharacterAnalysisTier,
  DEFAULT_CHARACTER_ANALYSIS_TIER,
  normalizeVisibleTier,
} from "@/features/character/lib/characterTier";
import {
  getRepresentativeWeaponCode,
  getWeaponGroupImageUrl,
  resolveWeaponName,
} from "@/features/character/lib/weaponMap";
import { buildHomeMetaView, type HomeMetaStats } from "@/features/home/lib/homeMetaShared";
import { buildHomeMetaStats } from "@/features/home/lib/homeMetaSnapshot";
import type { GroupEnrichmentData } from "@/features/lab/components/GroupCombatVisualCard";
import {
  comparePatchVersionsDescending,
  getPreviousSeasonPatchVersion,
  MAX_PUBLIC_PATCH_VERSION,
} from "@/features/patches/lib/publicPatchVersion";
import { computeCharacterMetaTiers } from "@/features/rankings/components/utils";
import {
  fetchSnapshotStatRows,
  hasRemoteSeasonSnapshot,
  markRemoteSnapshotStale,
  seasonSnapshot,
  seedRemoteSnapshotPointer,
  type SnapshotPointer,
} from "@/features/season-recap/lib/seasonSnapshot";
import { Link } from "@/i18n/navigation";
import { analytics } from "@/shared/lib/analytics";
import type { Tier } from "@/shared/lib/design-tokens";
import { setFeedbackContextState } from "@/shared/lib/feedbackContext";
import { cn } from "@/shared/lib/utils";
import { useL10n } from "@/shared/providers/L10nProvider";
import { WeaponIcon } from "@/shared/ui/WeaponIcon";
import { PowerCurve } from "./BuildAnalysisPanels";
import { BuildPresetTabs, getVisibleTraitPresets, useTraitPresetStats } from "./BuildPresetTabs";
import { BuildRecommendationSummary } from "./BuildRecommendationSummary";
import styles from "./CharacterAnalysis.module.css";
import { CharacterHeader } from "./CharacterHeader";
import { DeferredViewportSection } from "./DeferredViewportSection";
import { GroupAdvantageVisualizer } from "./GroupAdvantageVisualizer";
import { PatchNotesDisclosure } from "./PatchNotesDisclosure";
import type { RecommendationStatus } from "./PreGameSkillMatrix";
import { fetchStats, fetchStatsHistory, mergeSuccessfulPatchStats } from "./utils";

const CHARACTER_WEAPONS = characterBestWeapons as Record<
  string,
  Array<{ weaponCode: number; label: string; isDefault: boolean }>
>;

const latestStatsSnapshotPatch =
  seasonSnapshot.statsPatches.find(isVisibleStatsPatchVersion) ?? MAX_PUBLIC_PATCH_VERSION;

const RoleComboRpPanel = React.lazy(() =>
  import("./RoleComboRpPanel").then((m) => ({ default: m.RoleComboRpPanel }))
);
const PatchComparisonTab = React.lazy(() =>
  import("./PatchComparisonTab").then((m) => ({ default: m.PatchComparisonTab }))
);
const PatchLogTab = React.lazy(() =>
  import("./PatchLogTab").then((m) => ({ default: m.PatchLogTab }))
);
const CharacterDetailedAnalyzer = React.lazy(() =>
  import("@/features/character/components/CharacterDetailedAnalyzer").then((m) => ({
    default: m.CharacterDetailedAnalyzer,
  }))
);

interface CharacterWeaponMember {
  profileKey: string;
  characterCode: number;
  characterName: string;
  weapon: number | null;
  weaponName: string;
}

interface PartnerTypeInfo {
  role: string;
  fitRole: string;
  members: CharacterWeaponMember[];
}

function formatPartnerTypeLabel(role: string, fitRole: string) {
  const typedFitRole = fitRole.endsWith("형") ? fitRole : `${fitRole}형`;
  return `${typedFitRole} ${role}`;
}

function getCharacterWeaponHref(member: CharacterWeaponMember) {
  const weaponQuery = member.weapon != null ? `?weapon=${member.weapon}` : "";
  return `/character/${member.characterCode}${weaponQuery}`;
}

function CharacterWeaponPortrait({
  member,
  size = "compact",
}: {
  member: CharacterWeaponMember;
  size?: "compact" | "large";
}) {
  const weaponImage = getWeaponGroupImageUrl(member.weapon);
  const isLarge = size === "large";

  return (
    <span className={cn("relative block shrink-0", isLarge ? "h-12 w-12" : "h-8 w-8")}>
      <Image
        src={getCharacterMiniWebpUrl(member.characterCode)}
        alt={member.characterName}
        width={isLarge ? 48 : 32}
        height={isLarge ? 48 : 32}
        className="h-full w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-3)] object-cover object-top"
      />
      {weaponImage ? (
        <span
          className={cn(
            "weapon-icon-backdrop absolute -bottom-1 -right-1 grid place-items-center rounded-full border shadow-sm",
            isLarge ? "h-6 w-6" : "h-[18px] w-[18px]"
          )}
          title={member.weaponName}
        >
          <WeaponIcon
            src={weaponImage}
            alt={member.weaponName}
            size={isLarge ? 20 : 14}
            className={isLarge ? "h-5 w-5 object-contain" : "h-3.5 w-3.5 object-contain"}
          />
        </span>
      ) : null}
    </span>
  );
}

export function PartnerTypePopover({
  partner,
  membersLabel,
  profileUnit,
  align = "left",
}: {
  partner: PartnerTypeInfo;
  membersLabel: string;
  profileUnit: string;
  align?: "left" | "right";
}) {
  const label = formatPartnerTypeLabel(partner.role, partner.fitRole);

  const [mode, setMode] = React.useState<"preview" | "pinned" | null>(null);
  const open = mode !== null;
  const rootRef = React.useRef<HTMLSpanElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const contentId = React.useId();
  const preview = () => setMode((current) => current ?? "preview");

  React.useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setMode(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (rootRef.current?.contains(document.activeElement)) triggerRef.current?.focus();
      setMode(null);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  if (partner.members.length === 0) {
    return <span className={styles.roleCapsule}>{label}</span>;
  }

  return (
    <span
      ref={rootRef}
      className="relative inline-block"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") preview();
      }}
      onPointerLeave={(event) => {
        if (
          event.pointerType === "mouse" &&
          !event.currentTarget.contains(document.activeElement)
        ) {
          setMode((current) => (current === "preview" ? null : current));
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setMode(null);
      }}
    >
      <button
        type="button"
        ref={triggerRef}
        className={styles.roleCapsule}
        aria-expanded={open}
        aria-controls={contentId}
        onFocus={preview}
        onClick={() => setMode((current) => (current === "pinned" ? null : "pinned"))}
        aria-label={`${label}, ${membersLabel} ${partner.members.length}${profileUnit}`}
      >
        {label}
      </button>
      <span
        id={contentId}
        role="group"
        aria-label={label}
        hidden={!open}
        className={cn(
          "fixed inset-x-4 top-1/2 z-[1000] w-auto -translate-y-1/2 rounded-md border border-[var(--color-border-light)] bg-[var(--color-surface)] p-3 shadow-xl sm:absolute sm:inset-x-auto sm:top-[calc(100%+0.5rem)] sm:w-[min(22rem,calc(100vw-3rem))] sm:translate-y-0 sm:before:absolute sm:before:-top-2 sm:before:left-0 sm:before:h-2 sm:before:w-full sm:before:content-['']",
          align === "right" ? "sm:left-auto sm:right-0" : "sm:left-0 sm:right-auto"
        )}
      >
        {open && (
          <>
            <strong className="block text-sm text-[var(--color-foreground)]">{label}</strong>
            <span className="mt-2 block text-[10px] font-semibold text-[var(--color-muted-foreground)]">
              {membersLabel} · {partner.members.length}
              {profileUnit}
            </span>
            <span className="mt-1.5 grid grid-cols-2 gap-1.5">
              {partner.members.map((member) => (
                <Link
                  key={member.profileKey}
                  href={getCharacterWeaponHref(member)}
                  className="flex min-w-0 items-center gap-2 rounded border border-[var(--color-border)] bg-[var(--color-surface-2)] p-1.5 text-[var(--color-foreground)] transition-colors hover:border-[var(--color-accent)] hover:bg-[var(--color-surface-3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <CharacterWeaponPortrait member={member} />
                  <span className="min-w-0">
                    <strong className="block truncate text-[11px] font-semibold">
                      {member.characterName}
                    </strong>
                    <span className="mt-0.5 block truncate text-[10px] text-[var(--color-muted-foreground)]">
                      {member.weaponName}
                    </span>
                  </span>
                </Link>
              ))}
            </span>
          </>
        )}
      </span>
    </span>
  );
}

interface CharacterAnalysisClientProps {
  labData?: CharacterLabData;
  afterOverview?: React.ReactNode;
  initialPatches?: string[];
  snapshotPointer?: SnapshotPointer | null;
  staleSnapshotVersion?: string | null;
  initialStats?: CharacterStatsResponse | null;
  initialPrevStats?: CharacterStatsResponse | null;
  initialMetaTiers?: Record<string, Tier>;
  code: number;
  weaponTypeProfiles?: Record<
    string,
    {
      groupId?: string;
      role?: string;
      groupName: string;
      subtype: string;
      peers: CharacterWeaponMember[];
      signatures: Array<{
        partnerTypes: Array<{
          role: string;
          fitRole: string;
          members: CharacterWeaponMember[];
        }>;
        roleComposition: string;
        games: number;
        adjustedResidual: number;
      }>;
    }
  >;
}

export function QuickRecommendationSummary({
  build,
  buildPickRate,
  weaponTacticalSkills,
  characterCode,
  patchVersion,
  tier,
  bestWeapon,
  unavailable,
  labSource,
  selectedTrait = null,
  traitPresetStatus = "ready",
}: {
  build: CharacterLabBuild | null;
  buildPickRate?: number | null;
  weaponTacticalSkills?: TacticalSkillItem[];
  characterCode: number;
  patchVersion: string | null;
  tier: string;
  bestWeapon: number | null;
  unavailable: string;
  labSource?: string;
  selectedTrait?: number | null;
  traitPresetStatus?: RecommendationStatus;
}) {
  const effectiveCore = selectedTrait ?? build?.traitCode ?? null;
  const activeBuild =
    build?.traitCode === effectiveCore &&
    build.characterNum === characterCode &&
    build.weaponCode === bestWeapon
      ? build
      : null;

  return (
    <div className={styles.panelStack} data-selected-trait={effectiveCore}>
      <BuildRecommendationSummary
        key={`${characterCode}:${patchVersion}:${tier}:${bestWeapon}:${effectiveCore}`}
        characterCode={characterCode}
        patchVersion={patchVersion}
        tier={tier}
        bestWeapon={bestWeapon}
        mainCore={effectiveCore}
        traitPresetStatus={traitPresetStatus}
        coreTacticalSkills={activeBuild?.tacticalSkills}
        weaponTacticalSkills={weaponTacticalSkills ?? activeBuild?.weaponTacticalSkills}
      />
      {activeBuild && labSource ? <p className={styles.cheatFootnote}>{labSource}</p> : null}
      {!activeBuild && unavailable ? <p className={styles.cheatFootnote}>{unavailable}</p> : null}
      <PowerCurve build={activeBuild} pickRate={buildPickRate} />
    </div>
  );
}

function readWeaponFromLocation(): number | null {
  if (typeof window === "undefined") return null;

  const rawWeapon = new URL(window.location.href).searchParams.get("weapon");
  if (!rawWeapon) return null;

  const weapon = Number.parseInt(rawWeapon, 10);
  return Number.isFinite(weapon) ? weapon : null;
}

function replaceWeaponInLocation(weapon: number | null) {
  const url = new URL(window.location.href);
  if (weapon != null) {
    url.searchParams.set("weapon", String(weapon));
  } else {
    url.searchParams.delete("weapon");
  }
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}

const TIER_PREFERENCE_KEY = "ergg-character-analysis-tier";
const TIER_PREFERENCE_EVENT = "ergg-character-analysis-tier-changed";
let inMemoryTier: CharacterAnalysisTier = DEFAULT_CHARACTER_ANALYSIS_TIER;
let tierStorageWriteFailed = false;

function readTierPreference(): CharacterAnalysisTier {
  if (tierStorageWriteFailed) return inMemoryTier;
  try {
    return normalizeVisibleTier(window.localStorage.getItem(TIER_PREFERENCE_KEY));
  } catch {
    return inMemoryTier;
  }
}

function subscribeToTierPreference(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === TIER_PREFERENCE_KEY || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(TIER_PREFERENCE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(TIER_PREFERENCE_EVENT, onChange);
  };
}

function saveTierPreference(tier: CharacterAnalysisTier) {
  inMemoryTier = tier;
  try {
    window.localStorage.setItem(TIER_PREFERENCE_KEY, tier);
    tierStorageWriteFailed = false;
  } catch {
    // 저장소를 사용할 수 없어도 현재 탭에서는 선택을 유지한다.
    tierStorageWriteFailed = true;
  }
  window.dispatchEvent(new Event(TIER_PREFERENCE_EVENT));
}

function scheduleIdleHistoryFetch(load: () => void) {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(load, { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(load, 100);
  return () => window.clearTimeout(id);
}

export function CharacterAnalysisClient({
  afterOverview,
  labData,
  initialPatches,
  snapshotPointer,
  staleSnapshotVersion,
  initialStats,
  initialPrevStats,
  initialMetaTiers = {},
  code,
  weaponTypeProfiles = {},
}: CharacterAnalysisClientProps) {
  // Seed before any child starts its build or stats request in a passive effect.
  React.useLayoutEffect(() => {
    if (staleSnapshotVersion) markRemoteSnapshotStale(staleSnapshotVersion);
    if (snapshotPointer) seedRemoteSnapshotPointer(snapshotPointer);
  }, [snapshotPointer, staleSnapshotVersion]);

  const { l10n } = useL10n();
  const t = useTranslations("characterAnalysis");
  const characterHeaderT = useTranslations("characterHeader");
  const rebuildT = useTranslations("characterRebuild");
  const [traitSelection, setTraitSelection] = React.useState<{
    scope: string;
    trait: number;
  } | null>(null);
  const patches = React.useMemo(() => initialPatches ?? [], [initialPatches]);
  const selectablePatches = patches;

  const requestedTier = useTierFilterQuery();
  const preferredTier = React.useSyncExternalStore(
    subscribeToTierPreference,
    readTierPreference,
    () => DEFAULT_CHARACTER_ANALYSIS_TIER
  );
  const selectedTier = requestedTier ?? preferredTier;
  const setSelectedTier = (value: CharacterAnalysisTier) => {
    const tier = normalizeVisibleTier(value);
    replaceTierFilterQuery(tier);
    saveTierPreference(tier);
  };
  const [selectedPatch, setSelectedPatch] = React.useState<string | null>(() =>
    patches.includes(MAX_PUBLIC_PATCH_VERSION) ? MAX_PUBLIC_PATCH_VERSION : (patches[0] ?? null)
  );
  const [expandedSignatureProfiles, setExpandedSignatureProfiles] = React.useState<Set<string>>(
    () => new Set()
  );

  const [selectedWeapon, setSelectedWeapon] = React.useState<number | null>(() =>
    getRepresentativeWeaponCode(code)
  );

  React.useEffect(() => {
    const requestedWeapon = readWeaponFromLocation();
    const weapon = requestedWeapon ?? getRepresentativeWeaponCode(code);
    setSelectedWeapon(weapon);

    // 클라이언트 라우팅은 서버 Proxy redirect를 거치지 않을 수 있으므로
    // 대표 무기 선택 상태를 현재 URL에도 명시한다.
    if (requestedWeapon == null && weapon != null) {
      replaceWeaponInLocation(weapon);
    }
  }, [code]);

  // 무기 변경 시 URL 파라미터 동기화
  const handleWeaponChange = React.useCallback(
    (weapon: number | null) => {
      setSelectedWeapon(weapon);
      replaceWeaponInLocation(weapon);
      if (weapon != null) {
        analytics.weaponSelected(code, weapon, resolveWeaponName(weapon, l10n));
      }
    },
    [code, l10n]
  );

  const [allPatchStats, setAllPatchStats] = React.useState<(CharacterStatsResponse | null)[]>(
    () => {
      if (!patches.length) return [];
      const initial: (CharacterStatsResponse | null)[] = Array(patches.length).fill(null);
      if (initialStats) initial[0] = initialStats;
      if (initialPrevStats) initial[1] = initialPrevStats;
      return initial;
    }
  );
  const [loading, setLoading] = React.useState(false);
  const attemptedPatchFetchesRef = React.useRef<Set<string>>(new Set());
  const comparisonRef = React.useRef<HTMLDivElement>(null);

  const selectedPatchIndex = selectedPatch ? patches.indexOf(selectedPatch) : 0;
  const selectedPreviousPatch =
    selectedPatchIndex >= 0 ? (patches[selectedPatchIndex + 1] ?? null) : null;

  const stats = selectedPatchIndex >= 0 ? (allPatchStats[selectedPatchIndex] ?? null) : null;

  React.useEffect(() => {
    attemptedPatchFetchesRef.current.clear();
  }, [code, selectedPatch, selectedTier]);

  React.useEffect(() => {
    if (!selectablePatches.length) return;
    setSelectedPatch((current) =>
      current && selectablePatches.includes(current)
        ? current
        : selectablePatches.includes(MAX_PUBLIC_PATCH_VERSION)
          ? MAX_PUBLIC_PATCH_VERSION
          : selectablePatches[0]
    );
  }, [selectablePatches]);

  // 티어 변경 시 데이터 리페치
  React.useEffect(() => {
    let cancelled = false;

    if (selectedTier === DEFAULT_CHARACTER_ANALYSIS_TIER && initialStats) {
      setAllPatchStats(() => {
        const initial: (CharacterStatsResponse | null)[] = Array(patches.length).fill(null);
        if (initialStats) initial[0] = initialStats;
        if (initialPrevStats) initial[1] = initialPrevStats;
        return initial;
      });
      setSelectedWeapon(readWeaponFromLocation() ?? initialStats?.weapons?.[0]?.bestWeapon ?? null);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    const fetchPriorityStats = async () => {
      setLoading(true);
      setAllPatchStats([]);
      setSelectedWeapon(null);

      const priorityPatches = patches.slice(0, 2);
      const priorityResults = await Promise.all(
        priorityPatches.map((patch) => fetchStats(code, patch, selectedTier))
      );

      if (cancelled) {
        return;
      }

      const current = priorityResults[0] ?? null;
      setSelectedWeapon(readWeaponFromLocation() ?? current?.weapons?.[0]?.bestWeapon ?? null);

      setAllPatchStats((prev) => {
        const merged =
          prev.length === patches.length ? [...prev] : Array(patches.length).fill(null);
        priorityResults.forEach((result, index) => {
          merged[index] = result;
        });
        return merged;
      });
      setLoading(false);
    };

    void fetchPriorityStats().catch(() => {
      if (cancelled) {
        return;
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [code, initialPrevStats, initialStats, patches, selectedTier]);

  const previousHistoryTier = React.useRef(selectedTier);
  const hasInitialHistory = Boolean(initialStats && initialPrevStats);
  React.useEffect(() => {
    if (!patches.length) return;

    const deferHistory =
      hasInitialHistory &&
      selectedTier === DEFAULT_CHARACTER_ANALYSIS_TIER &&
      previousHistoryTier.current === selectedTier;
    previousHistoryTier.current = selectedTier;
    let cancelled = false;

    const fetchPatchHistory = async () => {
      if (patches[0]) await fetchSnapshotStatRows(patches[0]).catch(() => null);
      if (cancelled) return;
      const history = await fetchStatsHistory(code, patches, selectedTier);
      if (cancelled || !history) return;

      setAllPatchStats((prev) => {
        const merged =
          prev.length === patches.length ? [...prev] : Array(patches.length).fill(null);
        history.forEach((stat, index) => {
          const existing = merged[index];
          if (
            selectedTier === DEFAULT_CHARACTER_ANALYSIS_TIER &&
            existing &&
            stat &&
            existing.totalGames > stat.totalGames
          ) {
            return;
          }
          merged[index] = stat;
        });
        return merged;
      });
    };

    const cancelIdle = deferHistory ? scheduleIdleHistoryFetch(fetchPatchHistory) : undefined;
    if (!deferHistory) void fetchPatchHistory();

    return () => {
      cancelled = true;
      cancelIdle?.();
    };
  }, [code, patches, selectedTier, hasInitialHistory]);

  React.useEffect(() => {
    let cancelled = false;
    if (!selectedPatch || selectedPatchIndex < 0) return;
    const hasSelectedPatchStats = Boolean(allPatchStats[selectedPatchIndex]);
    const hasPreviousPatchStats =
      !selectedPreviousPatch || Boolean(allPatchStats[selectedPatchIndex + 1]);
    if (hasSelectedPatchStats && hasPreviousPatchStats) return;

    const requestKey = `${code}:${selectedTier}:${selectedPatch}:${selectedPreviousPatch ?? ""}`;
    if (attemptedPatchFetchesRef.current.has(requestKey)) return;
    attemptedPatchFetchesRef.current.add(requestKey);

    const fetchSelectedPatch = async () => {
      setLoading(true);
      const [selectedResult, previousResult] = await Promise.all([
        hasSelectedPatchStats
          ? Promise.resolve(allPatchStats[selectedPatchIndex])
          : fetchStats(code, selectedPatch, selectedTier),
        selectedPreviousPatch && !hasPreviousPatchStats
          ? fetchStats(code, selectedPreviousPatch, selectedTier)
          : Promise.resolve(allPatchStats[selectedPatchIndex + 1] ?? null),
      ]);
      if (cancelled) return;

      setAllPatchStats((prev) =>
        mergeSuccessfulPatchStats(
          prev,
          patches.length,
          selectedPatchIndex,
          selectedResult,
          previousResult,
          Boolean(selectedPreviousPatch)
        )
      );
      setSelectedWeapon(
        readWeaponFromLocation() ?? selectedResult?.weapons?.[0]?.bestWeapon ?? null
      );
      setLoading(false);
    };

    void fetchSelectedPatch().catch(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [
    allPatchStats,
    code,
    patches.length,
    selectedPatch,
    selectedPatchIndex,
    selectedPreviousPatch,
    selectedTier,
  ]);

  const currentPatch = selectedPatch ?? patches[0] ?? null;
  const initialPatch = patches[0] ?? null;

  React.useEffect(
    () =>
      setFeedbackContextState("character_analysis", {
        characterCode: code,
        tier: selectedTier,
        patch: currentPatch,
        weaponCode: selectedWeapon,
      }),
    [code, currentPatch, selectedTier, selectedWeapon]
  );

  const [homeMetaStatsByPatch, setHomeMetaStatsByPatch] = React.useState<
    Record<string, HomeMetaStats>
  >({});
  const currentHomeMetaStats = currentPatch ? homeMetaStatsByPatch[currentPatch] : undefined;
  const hasInitialMetaTiers = Object.keys(initialMetaTiers).length > 0;
  const isInitialMetaSelection =
    currentPatch === initialPatch && selectedTier === DEFAULT_CHARACTER_ANALYSIS_TIER;

  React.useEffect(() => {
    if (!currentPatch || currentHomeMetaStats) return;
    if (isInitialMetaSelection && hasInitialMetaTiers && !hasRemoteSeasonSnapshot) return;

    let cancelled = false;
    fetchSnapshotStatRows(currentPatch)
      .then((rows) => {
        if (cancelled) return;
        setHomeMetaStatsByPatch((current) => ({
          ...current,
          [currentPatch]: buildHomeMetaStats(currentPatch, null, rows, []),
        }));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [currentHomeMetaStats, currentPatch, hasInitialMetaTiers, isInitialMetaSelection]);

  const characterMetaTiers = React.useMemo(() => {
    if (!currentPatch) return {};

    if (currentHomeMetaStats) {
      const rankings = buildHomeMetaView(currentHomeMetaStats, selectedTier).rankingData.rankings;
      return computeCharacterMetaTiers(rankings, code);
    }

    return isInitialMetaSelection ? initialMetaTiers : {};
  }, [
    code,
    currentHomeMetaStats,
    currentPatch,
    initialMetaTiers,
    isInitialMetaSelection,
    selectedTier,
  ]);

  const availableWeapons = React.useMemo(() => {
    const statsByCode = new Map(
      (stats?.weapons ?? []).map((weapon) => [weapon.bestWeapon, weapon])
    );
    const codes = new Set(
      (CHARACTER_WEAPONS[String(code)] ?? []).map((weapon) => weapon.weaponCode)
    );
    for (const weapon of stats?.weapons ?? []) {
      if (weapon.bestWeapon != null && weapon.bestWeapon > 0) codes.add(weapon.bestWeapon);
    }
    return [...codes]
      .filter((weapon) => weapon > 0)
      .map((weapon) => ({
        code: weapon,
        name: resolveWeaponName(weapon, l10n),
        pickRate: loading ? undefined : statsByCode.get(weapon)?.pickRate,
      }));
  }, [code, stats?.weapons, loading, l10n]);

  const selectedWeaponStat = React.useMemo(() => {
    if (!stats?.weapons || selectedWeapon == null) return null;
    return stats.weapons.find((w) => w.bestWeapon === selectedWeapon) ?? null;
  }, [stats, selectedWeapon]);

  const displayStat = selectedWeapon != null ? selectedWeaponStat : stats;
  const charTier =
    displayStat && displayStat.totalGames > 0 && selectedWeapon != null
      ? (characterMetaTiers[String(selectedWeapon)] ?? null)
      : null;

  const comparisonPatches = React.useMemo(() => {
    const available = patches
      .filter(isVisibleStatsPatchVersion)
      .sort(comparePatchVersionsDescending);
    const newestAvailable = available[0];
    const latest =
      newestAvailable &&
      comparePatchVersionsDescending(newestAvailable, latestStatsSnapshotPatch) < 0
        ? newestAvailable
        : latestStatsSnapshotPatch;
    const minimumPatch = getPreviousSeasonPatchVersion(latest);
    return available
      .filter((patch) => comparePatchVersionsDescending(patch, minimumPatch) <= 0)
      .slice(0, 8);
  }, [patches]);

  const chartData = React.useMemo(() => {
    return comparisonPatches
      .map((patch) => {
        const s = allPatchStats[patches.indexOf(patch)];
        if (!s) return null;
        let winRate: number;
        let averageRP: number;
        if (selectedWeapon != null && s.weapons) {
          const w = s.weapons.find((ws) => ws.bestWeapon === selectedWeapon);
          if (!w || w.totalGames === 0) return null;
          winRate = w.winRate;
          averageRP = w.averageRP;
        } else {
          if (s.totalGames === 0) return null;
          winRate = s.winRate;
          averageRP = s.averageRP;
        }
        return {
          patch,
          winRate: parseFloat(winRate.toFixed(2)),
          averageRP: parseFloat(averageRP.toFixed(1)),
        };
      })
      .filter((d): d is { patch: string; winRate: number; averageRP: number } => d != null)
      .reverse();
  }, [patches, allPatchStats, selectedWeapon, comparisonPatches]);

  const traitBuilds = React.useMemo(
    () =>
      currentPatch === labData?.patch
        ? labData.builds.filter((build) => build.weaponCode === selectedWeapon)
        : [],
    [currentPatch, labData, selectedWeapon]
  );
  const traitPresets = useTraitPresetStats({
    characterCode: code,
    patchVersion: currentPatch,
    tier: selectedTier,
    bestWeapon: selectedWeapon,
  });
  const visibleTraitPresets = getVisibleTraitPresets(traitBuilds, traitPresets.stats);
  const requestedTrait = traitSelection?.scope === traitPresets.scope ? traitSelection.trait : null;
  const selectedTrait =
    traitPresets.status === "loading"
      ? null
      : (visibleTraitPresets.find((preset) => preset.traitCode === requestedTrait)?.traitCode ??
        visibleTraitPresets[0]?.traitCode ??
        null);
  const setSelectedTrait = (trait: number) => {
    setTraitSelection({ scope: traitPresets.scope, trait });
  };
  const selectedBuild = useBuildCompositions(
    traitBuilds.find((build) => build.traitCode === selectedTrait) ?? null
  );
  const weaponTacticalSkills =
    selectedBuild?.weaponTacticalSkills ??
    traitBuilds.find((build) => build.weaponTacticalSkills?.length)?.weaponTacticalSkills;
  const labPatch = labData?.patch;
  const labSource = (build: CharacterLabBuild, patch: string) =>
    rebuildT("source", { patch, count: build.sampleGames.toLocaleString() });
  const characterTypeEntries = React.useMemo(() => {
    if (selectedWeapon != null) {
      const profile =
        weaponTypeProfiles[String(selectedWeapon)] ?? weaponTypeProfiles.default ?? null;
      return profile ? [{ weaponCode: selectedWeapon, profile }] : [];
    }

    return Object.entries(weaponTypeProfiles).map(([weaponKey, profile]) => ({
      weaponCode: weaponKey === "default" ? null : Number(weaponKey),
      profile,
    }));
  }, [selectedWeapon, weaponTypeProfiles]);
  return (
    <div className={styles.workspace}>
      <section className={styles.hero}>
        <CharacterHeader
          selectedCode={code}
          selectedTier={selectedTier}
          setSelectedTier={setSelectedTier}
          patches={selectablePatches}
          selectedPatch={currentPatch}
          setSelectedPatch={setSelectedPatch}
          selectedWeapon={selectedWeapon}
          stats={stats}
          charTier={charTier}
          currentPatch={currentPatch}
          earlyDeathRate={selectedBuild?.earlyDeathRate ?? null}
          loading={loading}
        />
      </section>
      {(availableWeapons.length > 0 || selectedWeapon != null) && (
        <BuildPresetTabs
          builds={traitBuilds}
          selectedWeapon={selectedWeapon}
          availableWeapons={availableWeapons}
          onSelectWeapon={handleWeaponChange}
          stats={traitPresets.stats}
          status={traitPresets.status}
          selectedTrait={selectedTrait}
          onSelect={setSelectedTrait}
        />
      )}
      <QuickRecommendationSummary
        selectedTrait={selectedTrait}
        traitPresetStatus={traitPresets.status}
        build={selectedBuild}
        weaponTacticalSkills={weaponTacticalSkills}
        buildPickRate={
          traitPresets.stats?.find((preset) => preset.mainCore === selectedTrait)?.pickRate
        }
        characterCode={code}
        patchVersion={currentPatch}
        tier={selectedTier}
        bestWeapon={selectedWeapon}
        labSource={labPatch && selectedBuild ? labSource(selectedBuild, labPatch) : undefined}
        unavailable={
          labPatch && currentPatch !== labPatch && labData?.builds.length
            ? rebuildT("patchUnavailable", { patch: labPatch })
            : labPatch && currentPatch === labPatch && traitPresets.status === "ready"
              ? rebuildT("labUnavailable")
              : ""
        }
      />
      {afterOverview}
      <div className={styles.compositionAnalysis}>
        {characterTypeEntries.length > 0 ? (
          <section
            className={styles.typeSection}
            aria-labelledby="character-type-title"
            data-analysis-section="character-type"
          >
            <header className={styles.studioHeading}>
              <h2 id="character-type-title">
                <Users size={16} aria-hidden="true" />
                {characterHeaderT("characterType")}
              </h2>
              <p>{characterHeaderT("characterTypeHint")}</p>
            </header>
            <div className={styles.typeProfiles}>
              {characterTypeEntries.map(({ weaponCode, profile }) => {
                const signatureProfileKey = `${code}:${weaponCode ?? "default"}`;
                const signaturesExpanded = expandedSignatureProfiles.has(signatureProfileKey);
                const visibleSignatures = profile.signatures.slice(0, signaturesExpanded ? 20 : 6);

                return (
                  <article key={weaponCode ?? "default"} className={styles.typeProfile}>
                    <div className={styles.typeIdentity}>
                      <div className={styles.typeArchetype}>
                        <CharacterWeaponPortrait
                          size="large"
                          member={{
                            profileKey: `${code}_${weaponCode ?? "default"}`,
                            characterCode: code,
                            characterName: getCharacterName(code),
                            weapon: weaponCode,
                            weaponName:
                              weaponCode == null
                                ? characterHeaderT("allWeapons")
                                : resolveWeaponName(weaponCode, l10n),
                          }}
                        />
                        <div>
                          <p className={styles.typeWeapon}>
                            {weaponCode == null
                              ? characterHeaderT("allWeapons")
                              : resolveWeaponName(weaponCode, l10n)}
                          </p>
                          <h3>{profile.groupName}</h3>
                          {profile.subtype && (
                            <span className={styles.typeSubtype}>
                              {characterHeaderT("internalType")} · {profile.subtype}
                            </span>
                          )}
                        </div>
                      </div>
                      {profile.peers.length > 0 && (
                        <div className={styles.typePeers}>
                          <h4>{characterHeaderT("sameType")}</h4>
                          <div className={styles.peerChips}>
                            {profile.peers.map((peer) => (
                              <Link
                                key={peer.profileKey}
                                href={getCharacterWeaponHref(peer)}
                                className={styles.peerChip}
                              >
                                <CharacterWeaponPortrait member={peer} />
                                <span>
                                  <strong>{peer.characterName}</strong>
                                  <small>{peer.weaponName}</small>
                                </span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                      {profile.signatures.length > 0 && (
                        <div className={styles.typeSignatures}>
                          <div className={styles.signatureHeading}>
                            <h4>{characterHeaderT("signatureComposition")}</h4>
                            <span className={styles.goldBadge}>
                              TOP {Math.min(6, profile.signatures.length)}
                            </span>
                          </div>
                          <ol className={styles.signatureList}>
                            {visibleSignatures.map((signature, index) => (
                              <li
                                key={`${signature.roleComposition}-${signature.partnerTypes.map((partner) => `${partner.role}:${partner.fitRole}`).join("|")}`}
                              >
                                <span className={styles.signatureRank}>
                                  {String(index + 1).padStart(2, "0")}
                                </span>
                                <div className={styles.signatureComposition}>
                                  <div className={styles.roleCapsules}>
                                    {signature.partnerTypes.map((partner, partnerIndex) => (
                                      <React.Fragment key={`${partner.role}:${partner.fitRole}`}>
                                        {partnerIndex > 0 && (
                                          <span className={styles.roleCross} aria-hidden="true">
                                            ×
                                          </span>
                                        )}
                                        <PartnerTypePopover
                                          partner={partner}
                                          membersLabel={characterHeaderT("typeCharacters")}
                                          profileUnit={characterHeaderT("profileUnit")}
                                        />
                                      </React.Fragment>
                                    ))}
                                  </div>
                                  <p>{signature.roleComposition}</p>
                                </div>
                                <div className={styles.signaturePerformance}>
                                  <strong
                                    className={styles.rpBadge}
                                    data-tone={
                                      signature.adjustedResidual >= 0 ? "positive" : "negative"
                                    }
                                  >
                                    {signature.adjustedResidual >= 0 ? "+" : ""}
                                    {signature.adjustedResidual.toFixed(2)} RP
                                  </strong>
                                  <small>
                                    {signature.games.toLocaleString()}{" "}
                                    {characterHeaderT("gamesUnit")}
                                  </small>
                                </div>
                              </li>
                            ))}
                          </ol>
                          {profile.signatures.length > 6 && (
                            <button
                              type="button"
                              aria-expanded={signaturesExpanded}
                              onClick={() =>
                                setExpandedSignatureProfiles((current) => {
                                  const next = new Set(current);
                                  if (next.has(signatureProfileKey))
                                    next.delete(signatureProfileKey);
                                  else next.add(signatureProfileKey);
                                  return next;
                                })
                              }
                              className={styles.studioMore}
                            >
                              {signaturesExpanded
                                ? characterHeaderT("collapseSignatures")
                                : characterHeaderT("showMoreSignatures", {
                                    visible: visibleSignatures.length,
                                    total: Math.min(profile.signatures.length, 20),
                                  })}
                              <ChevronDown
                                size={14}
                                className={cn(signaturesExpanded && "rotate-180")}
                                aria-hidden="true"
                              />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {(() => {
                      const enrichment = profile.groupId
                        ? (groupEnrichmentJson as Record<string, GroupEnrichmentData>)[
                            profile.groupId
                          ]
                        : null;

                      // 캐릭터-무기별 실측 데이터 추출
                      const characterName = getCharacterName(code);
                      const weaponName =
                        weaponCode == null
                          ? characterHeaderT("allWeapons")
                          : resolveWeaponName(weaponCode, l10n);

                      // The lab rows arrive sample-sorted, and historical trait picks belong to
                      // their own patch. Only a same-patch selection can choose a lab trait.
                      const matchingBuilds =
                        labData?.builds.filter(
                          (b) => (weaponCode == null || b.weaponCode === weaponCode) && b.radar
                        ) ?? [];
                      const labTrait = currentPatch === labPatch ? selectedTrait : null;
                      const bestBuild =
                        labTrait == null
                          ? matchingBuilds[0]
                          : matchingBuilds.find((build) => build.traitCode === labTrait);
                      const day4 = bestBuild?.power.points.find(
                        (p) => p.phase === "day4Plus"
                      )?.value;

                      const characterStats =
                        bestBuild?.radar && day4 != null
                          ? {
                              radar: {
                                // 주력 화력 (평타 DPS와 스킬 화력 중 캐릭터 주력 데미지 반영)
                                firepower: Math.max(
                                  bestBuild.radar.skillFirepower,
                                  bestBuild.radar.basicAttackDPS
                                ),
                                killDecisiveness: bestBuild.radar.killDecisiveness,
                                ccContribution: bestBuild.radar.ccContribution,
                                survivability: bestBuild.radar.survivability,
                                lateGamePower: day4,
                              },
                              clutchStyle: bestBuild.resilience?.style,
                            }
                          : null;

                      if (!enrichment && !characterStats) return null;

                      return (
                        <GroupAdvantageVisualizer
                          enrichment={characterStats ? null : enrichment}
                          characterStats={characterStats}
                          characterName={characterStats ? characterName : undefined}
                          weaponName={characterStats ? weaponName : undefined}
                          source={
                            characterStats && bestBuild && labPatch
                              ? labSource(bestBuild, labPatch)
                              : rebuildT("groupSource", { patch: "12.1" })
                          }
                          groupName={profile.groupName}
                          role={
                            profile.role ||
                            (profile.groupId ? profile.groupId.split("-")[0] : undefined)
                          }
                        />
                      );
                    })()}
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {selectedWeapon != null && (
          <DeferredViewportSection>
            <RoleComboRpPanel characterCode={code} selectedWeapon={selectedWeapon} />
          </DeferredViewportSection>
        )}
        <p className={styles.compositionScope}>{rebuildT("synergyScope")}</p>
      </div>
      <div className={styles.twoColumns}>
        <section className={styles.section} data-analysis-section="patch-comparison">
          <header className={styles.studioHeading}>
            <h2>
              <BarChart2 size={16} aria-hidden="true" />
              {t("patchComparison")}
            </h2>
          </header>
          <div ref={comparisonRef}>
            <DeferredViewportSection>
              <PatchComparisonTab
                patchVersions={comparisonPatches}
                chartData={chartData}
                stats={stats}
                loading={loading}
                selectedCode={code}
              />
            </DeferredViewportSection>
          </div>
        </section>
        <section className={styles.section} data-analysis-section="patch-history">
          <header className={styles.studioHeading}>
            <h2>
              <FileText size={16} aria-hidden="true" />
              {t("patchNotes")}
            </h2>
          </header>
          <PatchNotesDisclosure
            key={`${code}:${MAX_PUBLIC_PATCH_VERSION}`}
            comparisonRef={comparisonRef}
          >
            <DeferredViewportSection>
              <PatchLogTab currentPatch={MAX_PUBLIC_PATCH_VERSION} selectedCode={code} />
            </DeferredViewportSection>
          </PatchNotesDisclosure>
        </section>
      </div>
      <section
        data-analysis-section="builds"
        className="dashboard-panel character-analysis-panel p-3 xl:col-span-2"
      >
        <header className={styles.studioHeading}>
          <h2>
            <BarChart3 size={16} aria-hidden="true" />
            {t("stats")}
          </h2>
          {currentPatch ? <p>{rebuildT("snapshotBuildSource", { patch: currentPatch })}</p> : null}
        </header>
        {!currentPatch || traitPresets.status === "loading" ? (
          <p className={styles.hint} role="status">
            {rebuildT(traitPresets.status === "loading" ? "summary.loading" : "noBuild")}
          </p>
        ) : (
          <DeferredViewportSection>
            <CharacterDetailedAnalyzer
              key={`${code}:${currentPatch}:${selectedTier}:${selectedWeapon}:${selectedTrait}`}
              characterCode={code}
              tier={selectedTier}
              patchVersion={currentPatch}
              bestWeapon={selectedWeapon}
              mainCore={selectedTrait}
              coreTacticalSkills={selectedBuild?.tacticalSkills}
              weaponTacticalSkills={weaponTacticalSkills}
            />
          </DeferredViewportSection>
        )}
      </section>
    </div>
  );
}
