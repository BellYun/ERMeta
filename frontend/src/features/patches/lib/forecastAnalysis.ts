import { PATCH_13_3_INTENT, PATCH_NOTES } from "@/data/13.3";
import report from "@/data/13.3-forecast-analysis.json";
import { PATCH_13_3_FORECAST_REASONS } from "@/data/13.3-forecast-reasons";
import { getCharacterPatchNote } from "@/data/patch-notes";
import { buildFallbackMap, getComboRoles, resolveCharacterName } from "@/features/character/lib/characterMap";
import { resolveWeaponName } from "@/features/character/lib/weaponMap";
import { TIER_DISPLAY_NAMES } from "@/features/rankings/components/TierBadge";
import { patchDataLanguage, type RouteLocale } from "@/i18n/routing";
import { loadL10nMap } from "@/shared/lib/serverL10n";
import { loadLocaleMessages } from "@/shared/lib/staticIntl";

export type ForecastCopy = typeof import("../../../../messages/ko.json").forecastAnalysis;
export async function getForecastCopy(locale: RouteLocale) {
  return (await loadLocaleMessages(locale)).forecastAnalysis as ForecastCopy;
}

type IndirectChange = (typeof report.indirectChanges)[number];
export function indirectName(change: IndirectChange, names: Map<string, string>) {
  switch (change.category) {
    case "traits":
      return names.get(`Trait/Name/${change.code}`) ?? change.name;
    case "equipment":
      return names.get(`Item/Name/${change.code}`) ?? change.name;
    case "skills":
      return names.get("Skill/Group/Name/4115000") ?? change.name;
    case "weaponSkills":
      return `${resolveWeaponName(change.code, names)} · ${names.get("Skill/Group/Name/3004000") ?? change.name} (D)`;
    default:
      return change.name;
  }
}

function buildForecastSummary({
  locale,
  prevTier,
  tierMid,
  changes,
  indirectLabels,
  deltaWinRate,
  deltaAverageRP,
  metaFactors,
  copy,
}: {
  locale: RouteLocale;
  prevTier: string;
  tierMid: string;
  changes: ReadonlyArray<{ target: string; changeType: string }>;
  indirectLabels: string[];
  deltaWinRate: number;
  deltaAverageRP: number;
  metaFactors: ReadonlyArray<{ label: string; contribution: number }>;
  copy: ForecastCopy;
}) {
  const tierLabel = (t: string) => TIER_DISPLAY_NAMES[t] ?? t;
  const buffCount = changes.filter((c) => c.changeType === "buff").length;
  const nerfCount = changes.filter((c) => c.changeType === "nerf").length;
  const reworkCount = changes.filter((c) => c.changeType === "rework").length;
  const signed = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });
  const topTargets = changes
    .slice(0, 2)
    .map((c) => c.target.split(" · ")[0].trim())
    .filter((v, i, arr) => arr.indexOf(v) === i);
  const topDriver = metaFactors[0];
  const movement = "DCBAS".indexOf(tierMid) - "DCBAS".indexOf(prevTier);

  if (locale === "ko") {
    const changeTone =
      buffCount > 0 && nerfCount === 0
        ? `${topTargets.join("·")} 상향(${buffCount}건)`
        : nerfCount > 0 && buffCount === 0
          ? `${topTargets.join("·")} 하향(${nerfCount}건)`
          : reworkCount > 0 && buffCount === 0 && nerfCount === 0
            ? `${topTargets.join("·")} 조정`
            : `${topTargets.join("·")} 상·하향 혼재`;
    const indirectNote =
      indirectLabels.length > 0 ? ` 및 간접 변경(${indirectLabels.slice(0, 2).join(", ")})` : "";
    const tierOutcome =
      movement > 0
        ? `${tierLabel(prevTier)} → ${tierLabel(tierMid)} 상승이 예상됩니다.`
        : movement < 0
          ? `${tierLabel(prevTier)} → ${tierLabel(tierMid)} 하락이 예상됩니다.`
          : `${tierLabel(tierMid)} 유지가 예상됩니다.`;
    const driverNote = topDriver
      ? ` (핵심 요인: ${topDriver.label} ${signed.format(topDriver.contribution)})`
      : "";
    return `13.2 ${tierLabel(prevTier)}에서 ${changeTone}${indirectNote} 영향으로 승률 ${signed.format(deltaWinRate)}%p, 평균 RP ${signed.format(deltaAverageRP)} 변동하며 ${tierOutcome}${driverNote}`;
  }

  const tierOutcome =
    movement > 0
      ? `${prevTier} → ${tierMid}`
      : movement < 0
        ? `${prevTier} → ${tierMid}`
        : `${tierMid} hold`;
  const driverNote = topDriver
    ? ` · ${topDriver.label} (${signed.format(topDriver.contribution)})`
    : "";
  return `${copy.win} ${signed.format(deltaWinRate)}%p, ${copy.rp} ${signed.format(deltaAverageRP)} (${tierOutcome}${driverNote})`;
}

export function getForecastAnalysis(locale: RouteLocale, copy: ForecastCopy) {
  const names = loadL10nMap(patchDataLanguage(locale));
  const fallback = buildFallbackMap();
  const character = (code: number) => resolveCharacterName(code, names, fallback);
  const weapon = (code: number) => (code === 0 ? copy.allWeapons : resolveWeaponName(code, names));
  const notes = new Map(PATCH_NOTES.map((note) => [note.characterCode, note]));
  const noteOrder = new Map(PATCH_NOTES.map((note, idx) => [note.characterCode, idx]));
  const indirectNames = report.indirectChanges.map((change) => {
    const category = change.category as "traits" | "skills" | "weaponSkills" | "equipment";
    return `${copy[category]} · ${indirectName(change, names)}`;
  });
  const rows = report.predictions
    .map((row) => {
      const changes = row.direct
        ? (notes
            .get(row.characterNum)
            ?.changes.filter(
              (change) =>
                change.weaponMasteryCode == null || change.weaponMasteryCode === row.bestWeapon
            ) ?? [])
        : [];
      const mapFactors = (list: ReadonlyArray<{ feature: string; contribution: number }>) =>
        list.map(({ feature, contribution }) => ({
          label: copy.feature[feature as keyof ForecastCopy["feature"]],
          contribution,
        }));
      const metaFactors = mapFactors(row.topFactors.deltaMetaScore);
      const curatedReason =
        locale === "ko"
          ? PATCH_13_3_FORECAST_REASONS[`${row.characterNum}:${row.bestWeapon}`]
          : undefined;
      const summary =
        curatedReason ??
        buildForecastSummary({
          locale,
          prevTier: row.prev.tier,
          tierMid: row.tierMid,
          changes,
          indirectLabels: row.indirect.map((idx) => indirectNames[idx]).filter(Boolean),
          deltaWinRate: row.delta.deltaWinRate,
          deltaAverageRP: row.delta.deltaAverageRP,
          metaFactors,
          copy,
        });
      return {
        key: `${row.characterNum}-${row.bestWeapon}`,
        characterNum: row.characterNum,
        bestWeapon: row.bestWeapon,
        patchOrder: noteOrder.get(row.characterNum) ?? Number.MAX_SAFE_INTEGER,
        roles: getComboRoles(row.characterNum, row.bestWeapon),
        name: character(row.characterNum),
        weapon: weapon(row.bestWeapon),
        prev: row.prev,
        expected: row.expected,
        delta: row.delta,
        tierLow: row.tierLow,
        tierMid: row.tierMid,
        tierHigh: row.tierHigh,
        movement: "DCBAS".indexOf(row.tierMid) - "DCBAS".indexOf(row.prev.tier),
        changes,
        intent: row.direct ? PATCH_13_3_INTENT[row.characterNum] : null,
        summary,
        indirect: row.indirect,
        factors: metaFactors,
        factorGroups: {
          meta: metaFactors,
          win: mapFactors(row.topFactors.deltaWinRate),
          rp: mapFactors(row.topFactors.deltaAverageRP),
        },
        analogs: row.analogs.map((a) => {
          const pastNote = getCharacterPatchNote(a.characterNum, a.patch);
          const pastChanges = (pastNote?.changes ?? []).filter(
            (change) =>
              change.weaponMasteryCode == null || change.weaponMasteryCode === a.bestWeapon
          );
          return {
            patch: a.patch,
            name: character(a.characterNum),
            weapon: weapon(a.bestWeapon),
            before: a.prevTier,
            after: a.nextTier,
            distance: a.distance,
            deltaWinRate: a.deltaWinRate,
            deltaAverageRP: a.deltaAverageRP,
            changes: pastChanges.slice(0, 2).map((change) => ({
              target: change.target,
              changeType: change.changeType,
              valueSummary: change.valueSummary ?? "",
            })),
          };
        }),
      };
    })
    .filter((row) => row.changes.length > 0);
  const indirectGroups = (["traits", "skills", "weaponSkills", "equipment"] as const).map(
    (category) => ({
      category,
      items: report.indirectChanges
        .filter((item) => item.category === category)
        .map((item) => ({
          code: item.code,
          name: indirectName(item, names),
          diffs: item.diffs.map((diff) => ({
            stat: diff.stat,
            valueSummary: diff.valueSummary,
            changeType: diff.changeType as "buff" | "nerf" | "rework",
          })),
        })),
    })
  );
  return {
    rows,
    indirectNames,
    indirectGroups,
    training: report.trainingSamples.deltaMetaScore,
    direct: rows.length,
    up: rows.filter((row) => row.movement > 0).length,
    down: rows.filter((row) => row.movement < 0).length,
  };
}

export type ForecastRow = ReturnType<typeof getForecastAnalysis>["rows"][number];
