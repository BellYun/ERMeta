"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import * as React from "react";
import { useTraitNames } from "@/features/character/hooks/useTraitNames";
import {
  loadSnapshotCoreRpMap,
  loadSnapshotTraits,
} from "@/features/character/lib/characterBuildSnapshot";
import type { TierGroup } from "@/features/character/lib/tier";
import type {
  TraitMainGroup,
  TraitSecondaryInfo,
  TraitSubOption,
} from "@/features/character/lib/traitBuildStats";
import {
  getTraitGroup,
  hasTraitIcon,
  TRAIT_CORES,
  TRAIT_SUBS_SLOT1,
  TRAIT_SUBS_SLOT2,
  type TraitGroup,
} from "@/features/character/lib/traitCodes";
import { cn } from "@/shared/lib/utils";
import { useL10n } from "@/shared/providers/L10nProvider";
import styles from "./CharacterTraitBuildAnalyzer.module.css";

interface Props {
  characterCode: number;
  tier: TierGroup;
  patchVersion: string | null;
  bestWeapon: number | null;
}

function byPickRate(
  a: { pickRate: number; totalGames: number },
  b: { pickRate: number; totalGames: number }
) {
  return b.pickRate - a.pickRate || b.totalGames - a.totalGames;
}

function TraitIcon({
  option,
  name,
  featured,
  core,
  rp,
}: {
  option: TraitSubOption & { code: number };
  name?: string;
  featured: boolean;
  core: boolean;
  rp?: number | null;
}) {
  const [imgError, setImgError] = React.useState(false);
  const t = useTranslations("characterTraitBuild");
  const family = getTraitGroup(option.code);
  const label = name ?? t(`groups.${family}.name`);
  const size = core ? 40 : 36;
  const pick = t("labels.pick", { value: option.pickRate.toFixed(1) });
  const win = option.totalGames > 0 ? t("labels.win", { value: option.winRate.toFixed(1) }) : null;
  const isHighWin = option.totalGames > 0 && option.winRate >= 12.5;

  return (
    <li
      className={styles.rune}
      data-trait-code={option.code}
      data-featured={featured || undefined}
      data-muted={!featured || undefined}
      title={[label, pick, win, rp != null ? `RP ${rp >= 0 ? "+" : ""}${rp.toFixed(1)}` : null]
        .filter(Boolean)
        .join(" · ")}
    >
      <span className={styles.icon}>
        {hasTraitIcon(option.code) && !imgError ? (
          <Image
            src={`/TraitSkill/TraitSkillIcon_${option.code}.png`}
            alt={label}
            width={size}
            height={size}
            className="game-icon-art"
            onError={() => setImgError(true)}
          />
        ) : (
          <span className={styles.iconFallback} style={{ width: size, height: size }}>
            {t(`groups.${family}.letter`)}
          </span>
        )}
      </span>
      <span className={styles.runeName}>{label}</span>
      <span className={styles.pickRate} data-top-pick={featured || undefined}>
        {pick}
      </span>
      {win && (
        <span className={styles.winBadge} data-high-win={isHighWin || undefined}>
          {win}
        </span>
      )}
      {rp != null && (
        <span className={styles.rpBadge} data-positive={rp >= 0 || undefined}>
          {rp >= 0 ? `+${rp.toFixed(1)}` : rp.toFixed(1)} RP
        </span>
      )}
    </li>
  );
}

function SlotRow({
  slot,
  label,
  codes,
  options,
  traitNames,
  core = false,
  coreRpMap,
}: {
  slot: "core" | "slot1" | "slot2";
  label: string;
  codes: readonly number[];
  options: TraitSubOption[];
  traitNames: Record<number, string>;
  core?: boolean;
  coreRpMap?: Record<number, number>;
}) {
  const t = useTranslations("characterTraitBuild");
  const optionsByCode = new Map(options.map((option) => [option.code, option]));
  const fixedOptions = codes.map((code) => ({
    totalGames: 0,
    pickRate: 0,
    winRate: 0,
    ...optionsByCode.get(code),
    code,
  }));
  const featured = fixedOptions.reduce<(typeof fixedOptions)[number] | undefined>(
    (best, option) =>
      option.pickRate > 0 && (!best || byPickRate(option, best) < 0) ? option : best,
    undefined
  );

  return (
    <div className={styles.slot} data-slot={slot}>
      <h4 className={styles.slotLabel}>{label}</h4>
      {fixedOptions.length ? (
        <ul className={styles.options} aria-label={label}>
          {fixedOptions.map((option) => (
            <TraitIcon
              key={option.code}
              option={option}
              name={traitNames[option.code]}
              featured={option.code === featured?.code}
              core={core}
              rp={core && coreRpMap ? coreRpMap[option.code] : undefined}
            />
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>{t("empty.cell")}</p>
      )}
    </div>
  );
}

function FamilySymbol({ family, size }: { family: TraitGroup; size: number }) {
  const t = useTranslations("characterTraitBuild");
  return family === "unknown" ? (
    <span aria-hidden="true">{t("groups.unknown.letter")}</span>
  ) : (
    <Image
      className={cn("game-icon-art", styles.familySymbol)}
      src={`/images/traits/${family}.webp`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      unoptimized
    />
  );
}

function TreeSummary({
  totalGames,
  pickRate,
  winRate,
  averageRP,
}: {
  totalGames: number;
  pickRate: number;
  winRate: number;
  averageRP?: number | null;
}) {
  const t = useTranslations("characterTraitBuild");
  const td = useTranslations("characterDetailed");
  return (
    <div className={styles.summary}>
      <div className={styles.metrics}>
        <span>
          {td("stats.total")} {t("labels.matches", { count: totalGames.toLocaleString() })}
        </span>
        <span>{t("labels.pick", { value: pickRate.toFixed(1) })}</span>
        {totalGames > 0 && (
          <span data-high-win={winRate >= 12.5 || undefined}>
            {t("labels.win", { value: winRate.toFixed(1) })}
          </span>
        )}
        {averageRP != null && (
          <span className={styles.metricRp} data-positive={averageRP >= 0 || undefined}>
            RP {averageRP >= 0 ? `+${averageRP.toFixed(1)}` : averageRP.toFixed(1)}
          </span>
        )}
      </div>
    </div>
  );
}

function SecondaryComparison({
  secondaries,
  selectedFamily,
}: {
  secondaries: TraitSecondaryInfo[];
  selectedFamily: TraitGroup;
}) {
  const t = useTranslations("characterTraitBuild");

  return (
    <div className={styles.slot} data-slot="overview">
      <h4 className={styles.slotLabel}>{t("labels.secondaryOverview")}</h4>
      <div className={styles.comparisonRows}>
        {secondaries.map((entry) => {
          const isSelected = entry.secGroup === selectedFamily;
          return (
            <div
              key={entry.secGroup}
              className={styles.comparisonRow}
              data-family={entry.secGroup}
              data-selected={isSelected || undefined}
              data-empty={entry.totalGames === 0 || undefined}
              aria-current={isSelected || undefined}
            >
              <span className={styles.comparisonName}>{t(`groups.${entry.secGroup}.name`)}</span>
              <span className={styles.comparisonBar} aria-hidden="true">
                <span style={{ width: `${entry.pickRate}%` }} />
              </span>
              <span className={styles.comparisonRate}>{entry.pickRate.toFixed(1)}%</span>
              {entry.totalGames > 0 && (
                <span className={styles.comparisonRate}>
                  {t("labels.win", { value: entry.winRate.toFixed(1) })}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function tabTarget(event: React.KeyboardEvent<HTMLButtonElement>, index: number, count: number) {
  let next: number;
  switch (event.key) {
    case "ArrowRight":
      next = (index + 1) % count;
      break;
    case "ArrowLeft":
      next = (index - 1 + count) % count;
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = count - 1;
      break;
    default:
      return null;
  }
  event.preventDefault();
  return next;
}

function PrimaryTraitTabs({
  id,
  groups,
  selectedGroup,
  onChange,
}: {
  id: string;
  groups: TraitMainGroup[];
  selectedGroup: TraitMainGroup;
  onChange: (group: TraitMainGroup) => void;
}) {
  const t = useTranslations("characterTraitBuild");
  const tabs = React.useRef<Partial<Record<TraitGroup, HTMLButtonElement | null>>>({});

  return (
    <div className={styles.tabs} role="tablist" aria-labelledby={`${id}-main`}>
      {groups.map((entry, index) => (
        <button
          key={entry.mainGroup}
          ref={(node) => {
            tabs.current[entry.mainGroup] = node;
          }}
          type="button"
          role="tab"
          id={`${id}-primary-tab-${entry.mainGroup}`}
          aria-controls={`${id}-primary-panel`}
          aria-selected={selectedGroup.mainGroup === entry.mainGroup}
          tabIndex={selectedGroup.mainGroup === entry.mainGroup ? 0 : -1}
          data-family={entry.mainGroup}
          className={styles.tab}
          title={t(`groups.${entry.mainGroup}.name`)}
          onClick={() => onChange(entry)}
          onKeyDown={(event) => {
            const next = tabTarget(event, index, groups.length);
            if (next == null) return;
            onChange(groups[next]);
            tabs.current[groups[next].mainGroup]?.focus({ preventScroll: true });
          }}
        >
          <FamilySymbol family={entry.mainGroup} size={20} />
          <span className={styles.tabName}>{t(`groups.${entry.mainGroup}.name`)}</span>
          <span className={styles.tabRate}>{entry.groupPickRate.toFixed(1)}%</span>
        </button>
      ))}
    </div>
  );
}

/** Each main family owns an independent secondary selection. */
export function TraitTreeMatrix({
  group,
  traitNames,
  coreRpMap,
  mainCore,
  primaryGroups,
  onPrimaryChange,
}: {
  group: TraitMainGroup;
  traitNames: Record<number, string>;
  coreRpMap?: Record<number, number>;
  mainCore?: number | null;
  primaryGroups?: TraitMainGroup[];
  onPrimaryChange?: (group: TraitMainGroup) => void;
}) {
  const t = useTranslations("characterTraitBuild");
  const id = React.useId();
  const tabs = React.useRef<Partial<Record<TraitGroup, HTMLButtonElement | null>>>({});
  const secondaries = React.useMemo(
    () => [...group.secondaries].sort(byPickRate),
    [group.secondaries]
  );
  const [secondarySelections, setSecondarySelections] = React.useState<
    Partial<Record<TraitGroup, TraitGroup>>
  >({});
  const selected =
    secondaries.find((entry) => entry.secGroup === secondarySelections[group.mainGroup]) ??
    secondaries[0];
  const hasPrimaryTabs =
    primaryGroups != null && primaryGroups.length > 1 && onPrimaryChange != null;
  const primaryCore =
    mainCore ??
    group.mainCoreOptions.reduce<TraitSubOption | undefined>(
      (best, option) =>
        option.code != null &&
        TRAIT_CORES[group.mainGroup].includes(option.code) &&
        option.pickRate > 0 &&
        (!best || byPickRate(option, best) < 0)
          ? option
          : best,
      undefined
    )?.code;

  function selectSecondary(family: TraitGroup) {
    setSecondarySelections((current) => ({ ...current, [group.mainGroup]: family }));
  }

  const groupRp = React.useMemo(() => {
    if (!coreRpMap) return null;
    let totalGames = 0;
    let rpSum = 0;
    for (const opt of group.mainCoreOptions) {
      if (opt.code != null && coreRpMap[opt.code] != null && opt.totalGames > 0) {
        rpSum += coreRpMap[opt.code] * opt.totalGames;
        totalGames += opt.totalGames;
      }
    }
    return totalGames > 0 ? rpSum / totalGames : null;
  }, [coreRpMap, group.mainCoreOptions]);

  function navigateTabs(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = tabTarget(event, index, secondaries.length);
    if (next == null) return;
    const family = secondaries[next].secGroup;
    selectSecondary(family);
    tabs.current[family]?.focus({ preventScroll: true });
  }

  return (
    <article className={styles.matrix} aria-label={t(`groups.${group.mainGroup}.name`)}>
      <div className={styles.trees}>
        <section
          className={styles.tree}
          data-family={group.mainGroup}
          aria-labelledby={`${id}-main`}
        >
          <header className={styles.header}>
            <h3 id={`${id}-main`} className={styles.treeLabel}>
              {t("labels.primary")}
            </h3>
            {hasPrimaryTabs ? (
              <PrimaryTraitTabs
                id={id}
                groups={primaryGroups}
                selectedGroup={group}
                onChange={onPrimaryChange}
              />
            ) : (
              <div className={styles.identity}>
                <div className={styles.family}>
                  <FamilySymbol family={group.mainGroup} size={28} />
                  <strong>{t(`groups.${group.mainGroup}.name`)}</strong>
                </div>
                {primaryCore != null && traitNames[primaryCore] && (
                  <span className={styles.coreBadge}>{traitNames[primaryCore]}</span>
                )}
              </div>
            )}
          </header>
          <div
            id={`${id}-primary-panel`}
            role={hasPrimaryTabs ? "tabpanel" : undefined}
            aria-labelledby={hasPrimaryTabs ? `${id}-primary-tab-${group.mainGroup}` : `${id}-main`}
            tabIndex={hasPrimaryTabs ? 0 : undefined}
            className={styles.panel}
          >
            <TreeSummary
              totalGames={group.totalGames}
              pickRate={group.groupPickRate}
              winRate={group.groupWinRate}
              averageRP={groupRp}
            />
            <SlotRow
              slot="core"
              label={t("labels.core")}
              codes={TRAIT_CORES[group.mainGroup]}
              options={group.mainCoreOptions}
              traitNames={traitNames}
              core
              coreRpMap={coreRpMap}
            />
            <SlotRow
              slot="slot1"
              label={t("labels.slot1")}
              codes={TRAIT_SUBS_SLOT1[group.mainGroup]}
              options={group.sub1Options}
              traitNames={traitNames}
            />
            <SlotRow
              slot="slot2"
              label={t("labels.slot2")}
              codes={TRAIT_SUBS_SLOT2[group.mainGroup]}
              options={group.sub2Options}
              traitNames={traitNames}
            />
          </div>
        </section>

        <section
          className={styles.tree}
          data-family={selected?.secGroup ?? "unknown"}
          aria-labelledby={`${id}-secondary`}
        >
          <header className={styles.header}>
            <h3 id={`${id}-secondary`} className={styles.treeLabel}>
              {t("labels.secondary")}
            </h3>
            {selected && (
              <div className={styles.tabs} role="tablist" aria-labelledby={`${id}-secondary`}>
                {secondaries.map((entry, index) => (
                  <button
                    key={entry.secGroup}
                    ref={(node) => {
                      tabs.current[entry.secGroup] = node;
                    }}
                    type="button"
                    role="tab"
                    id={`${id}-tab-${entry.secGroup}`}
                    aria-controls={`${id}-panel`}
                    aria-selected={selected.secGroup === entry.secGroup}
                    tabIndex={selected.secGroup === entry.secGroup ? 0 : -1}
                    data-family={entry.secGroup}
                    data-empty={entry.totalGames === 0 || undefined}
                    className={styles.tab}
                    title={t(`groups.${entry.secGroup}.name`)}
                    onClick={() => selectSecondary(entry.secGroup)}
                    onKeyDown={(event) => navigateTabs(event, index)}
                  >
                    <FamilySymbol family={entry.secGroup} size={20} />
                    <span className={styles.tabName}>{t(`groups.${entry.secGroup}.name`)}</span>
                    <span className={styles.tabRate}>{entry.pickRate.toFixed(1)}%</span>
                  </button>
                ))}
              </div>
            )}
          </header>
          {selected ? (
            <div
              id={`${id}-panel`}
              role="tabpanel"
              aria-labelledby={`${id}-tab-${selected.secGroup}`}
              tabIndex={0}
              className={styles.panel}
            >
              <TreeSummary
                totalGames={selected.totalGames}
                pickRate={selected.pickRate}
                winRate={selected.winRate}
              />
              <SecondaryComparison secondaries={secondaries} selectedFamily={selected.secGroup} />
              <SlotRow
                slot="slot1"
                label={t("labels.slot1")}
                codes={TRAIT_SUBS_SLOT1[selected.secGroup]}
                options={selected.optionTrait1Options}
                traitNames={traitNames}
              />
              <SlotRow
                slot="slot2"
                label={t("labels.slot2")}
                codes={TRAIT_SUBS_SLOT2[selected.secGroup]}
                options={selected.optionTrait2Options}
                traitNames={traitNames}
              />
            </div>
          ) : (
            <p className={styles.empty}>{t("empty.cell")}</p>
          )}
        </section>
      </div>
    </article>
  );
}

export function CharacterTraitBuildAnalyzer({
  characterCode,
  tier,
  patchVersion,
  bestWeapon,
}: Props) {
  const { l10n } = useL10n();
  const t = useTranslations("characterTraitBuild");
  const [builds, setBuilds] = React.useState<TraitMainGroup[]>([]);
  const [coreRpMap, setCoreRpMap] = React.useState<Record<number, number>>({});
  const traitNames = useTraitNames(l10n);
  const [loading, setLoading] = React.useState(false);
  const [selectedMainFamily, setSelectedMainFamily] = React.useState<TraitGroup | null>(null);
  const sortedBuilds = React.useMemo(
    () =>
      [...builds].sort((a, b) => b.groupPickRate - a.groupPickRate || b.totalGames - a.totalGames),
    [builds]
  );

  const selectedGroup =
    sortedBuilds.find((group) => group.mainGroup === selectedMainFamily) ?? sortedBuilds[0];

  React.useEffect(() => {
    if (!patchVersion) return;

    setLoading(true);
    setSelectedMainFamily(null);
    const controller = new AbortController();
    const selection = { characterCode, tier, patchVersion, bestWeapon };
    Promise.all([
      loadSnapshotTraits(selection, controller.signal),
      loadSnapshotCoreRpMap(selection, controller.signal).catch(() => ({})),
    ])
      .then(([result, rpMap]) => {
        if (!controller.signal.aborted) {
          setBuilds(result.builds);
          setCoreRpMap(rpMap);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setBuilds([]);
          setCoreRpMap({});
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [characterCode, tier, patchVersion, bestWeapon]);

  if (loading) {
    return (
      <div className={styles.builds} aria-busy="true">
        <div className={cn(styles.matrix, styles.skeleton)} aria-hidden="true">
          <div className={styles.trees}>
            {[0, 1].map((column) => (
              <div key={column} className={styles.skeletonColumn}>
                <div className={styles.skeletonHeader} />
                <div className={styles.skeletonTree} />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!selectedGroup) {
    return (
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-center text-sm text-[var(--color-muted-foreground)]">
        {t("empty.builds")}
      </div>
    );
  }

  return (
    <div className={styles.builds}>
      <TraitTreeMatrix
        key={`${characterCode}:${tier}:${patchVersion}:${bestWeapon}`}
        group={selectedGroup}
        traitNames={traitNames}
        coreRpMap={coreRpMap}
        primaryGroups={sortedBuilds}
        onPrimaryChange={(group) => setSelectedMainFamily(group.mainGroup)}
      />
    </div>
  );
}
