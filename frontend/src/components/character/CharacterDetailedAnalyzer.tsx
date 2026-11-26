"use client";

import { Layers, ListOrdered } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import itemNameMap from "@/../const/itemNameMap.json";
import { useL10n, useL10nNamespace } from "@/components/L10nProvider";
import type { EquipmentBuildResult, BuildSummary } from "@/domain/equipmentStats";
import { useTraitNames } from "@/hooks/useTraitNames";
import type { TacticalSkillItem } from "@/lib/characterAnalysisData";
import {
  loadSnapshotCoreRpMap,
  loadSnapshotEquipment,
  loadSnapshotTraits,
} from "@/lib/characterBuildSnapshot";
import type { TraitMainGroup, TraitSubOption } from "@/lib/traitBuildStats";
import { cn } from "@/lib/utils";
import styles from "./CharacterBuildAnalyzer.module.css";
import { CharacterSkillBuildAnalyzer } from "./CharacterSkillBuildAnalyzer";
import { TraitTreeMatrix } from "./CharacterTraitBuildAnalyzer";
import { ItemIcon, WinRateSpan, SLOTS } from "./shared";
import { GameDataTooltipProvider } from "./shared/GameDataTooltip";

/** l10n에 `Item/Name/{code}` 가 있으면 우선, 없으면 정적 itemNameMap 폴백. */
function useLocalizedItemNames(l10n: Map<string, string>): Record<number, string> {
  return React.useMemo(() => {
    const overlay: Record<number, string> = {};
    for (const [code, name] of Object.entries(itemNameMap as Record<string, string>)) {
      const localized = l10n.get(`Item/Name/${code}`);
      overlay[Number(code)] = localized ?? name;
    }
    return overlay;
  }, [l10n]);
}

// ─── 타입 ──────────────────────────────────────────────────────────────────────

interface Props {
  characterCode: number;
  tier: string;
  patchVersion: string | null;
  bestWeapon: number | null;
  mainCore?: number | null;
  fallbackTacticalSkills?: TacticalSkillItem[];
}

function createSlotLabels(t: (key: string) => string): Record<(typeof SLOTS)[number], string> {
  return {
    weapon: t("slots.weapon"),
    chest: t("slots.chest"),
    head: t("slots.head"),
    arm: t("slots.arm"),
    leg: t("slots.leg"),
  };
}

function BuildPickRate({ value }: { value: number }) {
  return (
    <span className={styles.pickRate}>
      <span>{value.toFixed(1)}%</span>
      <span className={styles.pickRateTrack} aria-hidden="true">
        <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </span>
    </span>
  );
}

function BuildWinRate({ value }: { value: number }) {
  return (
    <span className={styles.winRate} data-positive={value >= 12.5}>
      <WinRateSpan winRate={value} />
    </span>
  );
}

function AverageRpBadge({ value }: { value: number }) {
  const rounded = Number(value.toFixed(0));
  return (
    <span
      className={styles.rpBadge}
      data-sign={rounded > 0 ? "positive" : rounded < 0 ? "negative" : "neutral"}
    >
      {rounded > 0 ? "+" : ""}
      {rounded}
    </span>
  );
}

// 주요 빌드 표(메인 특성 컬럼 없는 버전)

function TopBuildsTableFiltered({
  builds,
  itemNames,
}: {
  builds: BuildSummary[];
  itemNames: Record<number, string>;
}) {
  const t = useTranslations("characterDetailed");
  const slotLabels = React.useMemo(() => createSlotLabels(t), [t]);
  const headingId = React.useId();
  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <header className={cn(styles.heading, styles.cardHeading)}>
        <h4 id={headingId} className={styles.title}>
          <ListOrdered size={16} aria-hidden="true" />
          {t("sections.topBuilds")}
        </h4>
      </header>

      {/* 모바일 카드 레이아웃 */}
      <div className={styles.mobileBuilds}>
        {builds.map((b, i) => (
          <article key={i} className={styles.mobileBuild}>
            <div className={styles.mobileBuildHeading}>
              {t("labels.buildNumber", { number: i + 1 })}
            </div>
            <div className={styles.mobileItems}>
              {SLOTS.map((s) => {
                const code = b[s];
                return (
                  <div key={s} className={styles.mobileItem}>
                    <span title={slotLabels[s]}>{slotLabels[s]}</span>
                    <ItemIcon
                      code={code}
                      name={code != null ? itemNames[code] : undefined}
                      size={36}
                    />
                  </div>
                );
              })}
            </div>
            <dl className={styles.mobileStats}>
              <div>
                <dt>{t("stats.pickRate")}</dt>
                <dd>
                  <BuildPickRate value={b.pickRate} />
                </dd>
              </div>
              <div>
                <dt>{t("stats.winRate")}</dt>
                <dd>
                  <BuildWinRate value={b.winRate} />
                </dd>
              </div>
              <div>
                <dt>{t("stats.averageRank")}</dt>
                <dd>#{b.averageRank.toFixed(1)}</dd>
              </div>
              <div>
                <dt>{t("stats.averageRp")}</dt>
                <dd>
                  <AverageRpBadge value={b.averageRP} />
                </dd>
              </div>
            </dl>
          </article>
        ))}
      </div>

      {/* 데스크탑 테이블 레이아웃 */}
      <div className={styles.tableScroll} role="region" aria-labelledby={headingId} tabIndex={0}>
        <table className={styles.buildTable}>
          <thead>
            <tr>
              <th scope="col" className={styles.buildRankCell}>
                #
              </th>
              {SLOTS.map((s) => (
                <th key={s} scope="col" className={styles.buildItemCell}>
                  {slotLabels[s]}
                </th>
              ))}
              <th scope="col">{t("stats.pickRate")}</th>
              <th scope="col">{t("stats.winRate")}</th>
              <th scope="col">{t("stats.averageRank")}</th>
              <th scope="col">{t("stats.averageRp")}</th>
            </tr>
          </thead>
          <tbody>
            {builds.map((b, i) => (
              <tr key={i}>
                <th scope="row" className={styles.buildRankCell}>
                  {i + 1}
                </th>
                {SLOTS.map((s) => {
                  const code = b[s];
                  return (
                    <td key={s} className={styles.buildItemCell}>
                      <div className={styles.buildItemIcon}>
                        <ItemIcon
                          code={code}
                          name={code != null ? itemNames[code] : undefined}
                          size={36}
                        />
                      </div>
                    </td>
                  );
                })}
                <td>
                  <BuildPickRate value={b.pickRate} />
                </td>
                <td>
                  <BuildWinRate value={b.winRate} />
                </td>
                <td>#{b.averageRank.toFixed(1)}</td>
                <td>
                  <AverageRpBadge value={b.averageRP} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ─── 슬롯별 인기 아이템 ────────────────────────────────────────────────────────

/* Hallmark · component-scope · Open Studio · critique: P4 H4 E4 S4 R5 V4 */
function SlotPopularityGrid({
  slotPopularity,
  itemNames,
}: {
  slotPopularity: EquipmentBuildResult["slotPopularity"];
  itemNames: Record<number, string>;
}) {
  const t = useTranslations("characterDetailed");
  const slotLabels = React.useMemo(() => createSlotLabels(t), [t]);
  const headingId = React.useId();

  return (
    <section aria-labelledby={headingId} className={styles.card}>
      <header className={cn(styles.heading, styles.cardHeading)}>
        <h4 id={headingId} className={styles.title}>
          <Layers size={16} aria-hidden="true" />
          {t("sections.slotPopularity")}
        </h4>
      </header>
      <div className={styles.slotGrid}>
        {SLOTS.map((slot) => {
          const items = [...slotPopularity[slot]]
            .sort((a, b) => b.pickRate - a.pickRate)
            .slice(0, 3);
          const slotHeadingId = `${headingId}-${slot}`;
          return (
            <section key={slot} className={styles.slotColumn} aria-labelledby={slotHeadingId}>
              <h5 id={slotHeadingId} className={styles.slotHeading}>
                {slotLabels[slot]}
              </h5>
              {items.length > 0 ? (
                <ol aria-labelledby={slotHeadingId} className={styles.slotItems}>
                  {items.map((item, index) => {
                    const name = itemNames[item.code] ?? String(item.code);
                    return (
                      <li key={item.code} className={styles.slotItem}>
                        <div className={styles.slotItemIdentity}>
                          <span className={styles.slotItemRank}>{index + 1}</span>
                          <ItemIcon code={item.code} name={name} size={32} />
                          <span className={styles.slotItemName} title={name}>
                            {name}
                          </span>
                        </div>
                        <dl className={styles.slotItemStats}>
                          <div>
                            <dt>{t("stats.pickRate")}</dt>
                            <dd>{item.pickRate.toFixed(1)}%</dd>
                          </div>
                          <div>
                            <dt>{t("stats.winRate")}</dt>
                            <dd>
                              <BuildWinRate value={item.winRate} />
                            </dd>
                          </div>
                        </dl>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className={styles.slotEmpty}>{t("empty.itemBuilds")}</p>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}

// ─── 메인 컴포넌트 ─────────────────────────────────────────────────────────────

export function CharacterDetailedAnalyzer({
  characterCode,
  tier,
  patchVersion,
  bestWeapon,
  mainCore,
  fallbackTacticalSkills,
}: Props) {
  const { l10n } = useL10n();
  const { l10n: itemNamesL10n } = useL10nNamespace("item-names");
  const t = useTranslations("characterDetailed");
  const [traitBuilds, setTraitBuilds] = React.useState<TraitMainGroup[]>([]);
  const [coreRpMap, setCoreRpMap] = React.useState<Record<number, number>>({});
  const [selectedComboIdx, setSelectedComboIdx] = React.useState<number>(-1);
  const [equipData, setEquipData] = React.useState<EquipmentBuildResult | null>(null);
  const [traitLoading, setTraitLoading] = React.useState(false);
  const [equipLoading, setEquipLoading] = React.useState(false);
  const traitNames = useTraitNames(l10n);
  const itemNames = useLocalizedItemNames(itemNamesL10n);

  // 메인 특성 그룹 로드
  React.useEffect(() => {
    if (!patchVersion) return;

    setTraitLoading(true);
    setTraitBuilds([]);
    setCoreRpMap({});
    setSelectedComboIdx(-1);
    setEquipData(null);

    const controller = new AbortController();
    const selection = { characterCode, tier, patchVersion, bestWeapon, mainCore };
    Promise.all([
      loadSnapshotTraits(selection, controller.signal),
      loadSnapshotCoreRpMap(selection, controller.signal).catch(() => ({})),
    ])
      .then(([{ builds }, rpMap]) => {
        if (controller.signal.aborted) return;
        setTraitBuilds(builds);
        setCoreRpMap(rpMap);
        if (builds.length > 0) setSelectedComboIdx(0);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setTraitBuilds([]);
          setCoreRpMap({});
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setTraitLoading(false);
      });
    return () => controller.abort();
  }, [characterCode, tier, patchVersion, bestWeapon, mainCore]);

  // 헤더에서 선택한 핵심 특성을 우선하고, 독립 사용 시에는 인기 특성을 선택한다.
  const controlledGroup =
    mainCore != null
      ? (traitBuilds.find((group) =>
          group.mainCoreOptions.some((option) => option.code === mainCore)
        ) ?? null)
      : null;
  const selectedGroup =
    mainCore != null
      ? controlledGroup
      : selectedComboIdx >= 0
        ? (traitBuilds[selectedComboIdx] ?? null)
        : null;
  const selectedMainCore =
    mainCore ??
    selectedGroup?.mainCoreOptions.reduce<TraitSubOption | null>(
      (best, o) => (!best || o.pickRate > best.pickRate ? o : best),
      null
    )?.code ??
    null;

  React.useEffect(() => {
    if (selectedComboIdx < 0 || !patchVersion || selectedMainCore == null) return;

    setEquipLoading(true);
    setEquipData(null);

    const controller = new AbortController();
    loadSnapshotEquipment(
      { characterCode, tier, patchVersion, bestWeapon, mainCore: selectedMainCore },
      controller.signal
    )
      .then((result) => {
        if (!controller.signal.aborted) setEquipData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setEquipData(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setEquipLoading(false);
      });
    return () => controller.abort();
  }, [selectedComboIdx, selectedMainCore, characterCode, tier, patchVersion, bestWeapon]);

  const sortedTopBuilds = React.useMemo(() => {
    if (!equipData?.topBuilds) return [];
    return [...equipData.topBuilds].sort((a, b) => b.averageRP - a.averageRP);
  }, [equipData]);

  // ── 로딩 ─────────────────────────────────────────────────────────────────────
  if (traitLoading) {
    return (
      <div className="space-y-3">
        <div className="h-10 rounded-md bg-[var(--color-surface)]" />
        <div className="h-40 rounded-md bg-[var(--color-surface)]" />
        <div className="h-40 rounded-md bg-[var(--color-surface)]" />
      </div>
    );
  }

  // ── 표본 확인 중 ─────────────────────────────────────────────────────────────
  if (traitBuilds.length === 0) {
    return (
      <div className="metric-card flex flex-col items-center gap-2 p-6 text-[var(--color-muted-foreground)]">
        <Layers className="h-8 w-8 opacity-40" />
        <p className="text-sm">{t("empty.detailed")}</p>
      </div>
    );
  }

  const hasEquipData =
    equipData &&
    (equipData.topBuilds.length > 0 || SLOTS.some((s) => equipData.slotPopularity[s].length > 0));

  return (
    <GameDataTooltipProvider>
      <div className="space-y-3">
        {mainCore != null && !selectedGroup && (
          <p className="py-3 text-sm text-[var(--color-muted-foreground)]">
            {t("empty.detailed")}
          </p>
        )}

        {/* 선택된 조합 상세 */}
        {selectedGroup && (
          <>
            <TraitTreeMatrix
              key={`${characterCode}:${tier}:${patchVersion}:${bestWeapon}`}
              group={selectedGroup}
              traitNames={traitNames}
              coreRpMap={coreRpMap}
              mainCore={selectedMainCore}
              primaryGroups={mainCore == null ? traitBuilds : undefined}
              onPrimaryChange={(group) => setSelectedComboIdx(traitBuilds.indexOf(group))}
            />

            <CharacterSkillBuildAnalyzer
              characterCode={characterCode}
              tier={tier}
              patchVersion={patchVersion}
              bestWeapon={bestWeapon}
              mainCore={selectedMainCore}
              fallbackTacticalSkills={fallbackTacticalSkills}
            />

            {/* 아이템 빌드 */}
            {equipLoading ? (
              <div className="space-y-3">
                <div className="h-40 rounded-md bg-[var(--color-surface)]" />
                <div className="h-60 rounded-md bg-[var(--color-surface)]" />
              </div>
            ) : hasEquipData ? (
              <div className="space-y-3">
                <header className={styles.heading}>
                  <h3 className={styles.title}>
                    <Layers size={16} aria-hidden="true" />
                    {t("sections.itemBuilds")}
                  </h3>
                </header>
                {equipData!.topBuilds.length > 0 && (
                  <TopBuildsTableFiltered builds={sortedTopBuilds} itemNames={itemNames} />
                )}
                {SLOTS.some((s) => equipData!.slotPopularity[s].length > 0) && (
                  <SlotPopularityGrid
                    slotPopularity={equipData!.slotPopularity}
                    itemNames={itemNames}
                  />
                )}
              </div>
            ) : (
              <div className="metric-card p-5 text-center text-sm text-[var(--color-muted-foreground)]">
                {t("empty.itemBuilds")}
              </div>
            )}
          </>
        )}
      </div>
    </GameDataTooltipProvider>
  );
}
