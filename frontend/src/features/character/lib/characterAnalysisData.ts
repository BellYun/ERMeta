/** Public aggregates have two schema versions. Missing measurements stay null. */
export const CHARACTER_LAB_PATCH = "13.2";
export const KIOSK_MATERIALS = [
  "forceCore",
  "meteorite",
  "treeOfLife",
  "mythril",
  "bloodPack",
] as const;
export const POWER_PHASES = [
  "D1D",
  "D1N",
  "D2D",
  "D2N",
  "D3D",
  "D3N",
  "D4D",
  "D4N",
  "D5D",
  "D5N",
] as const;

export interface KioskRecommendation {
  material: (typeof KIOSK_MATERIALS)[number];
  item: { id: number; name: string } | null;
  pickRate: number | null;
  winRate: number | null;
  sampleGames: number | null;
}

export interface CharacterMatchup {
  characterNum: number;
  characterName: string;
  advantageDelta: number;
  games: number | null;
  winRate: number | null;
  summary: string | null;
}

export interface CharacterResilience {
  grade: "S" | "A" | "B" | "C" | "D" | null;
  style: "CLUTCH_CARRY" | "SURVIVAL_RUNNER" | "TACTICAL_BALANCED" | "VULNERABLE" | null;
  totalGames: number | null;
  crisisGames: number | null;
  revivedSurvivalRate: number | null;
  killPaceChangeRate: number | null;
  clutchDefenseRate: number | null;
  crisisKillsPerGame: number | null;
  saviorPerGame: number | null;
  escapeRate: number | null;
}

export interface CharacterRadar {
  skillFirepower: number;
  basicAttackDPS: number;
  ccContribution: number;
  visionControl: number;
  killDecisiveness: number;
  survivability: number;
}

export interface CharacterPowerRank {
  phase: string;
  rank: number | null;
  total: number;
}

export interface CharacterBuildComposition {
  compositionKey: string;
  members: Array<{ characterNum: number; weaponCode: number }>;
  games: number;
  adjustedResidual: number;
}

export interface TraitSubStatItem {
  code: number;
  name: string;
  games: number;
  pickRate: number;
  winRate: number;
  avgRp: number;
  avgInGameRp?: number;
}

export interface TacticalSkillItem {
  code: number;
  games: number;
  pickRate: number;
  winRate: number;
  avgRank?: number;
  avgRp?: number;
  avgInGameRp?: number;
  avgLevel?: number;
  maxLevel?: number;
}

export interface CharacterLabBuild {
  buildKey: string;
  characterNum: number;
  weaponCode: number;
  traitCode: number;
  traitName: string;
  sampleGames: number;
  winRate: number | null;
  earlyDeathRate: number | null;
  averageRank: number | null;
  radar: CharacterRadar | null;
  kiosk: KioskRecommendation[];
  power: {
    metric: "killPace" | "killShare";
    points: Array<{ phase: string; value: number | null }>;
    ranks?: CharacterPowerRank[];
  };
  compositions?: CharacterBuildComposition[];
  compositionsDeferred?: boolean;
  counters: CharacterMatchup[];
  prey: CharacterMatchup[];
  resilience: CharacterResilience | null;
  traitSubStats?: Record<number, TraitSubStatItem>;
  tacticalSkills?: TacticalSkillItem[];
  weaponTacticalSkills?: TacticalSkillItem[];
}

export interface CharacterLabData {
  patch: string;
  builds: CharacterLabBuild[];
}

type Row = Record<string, unknown>;
function row(value: unknown): Row {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : {};
}
function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}
function percentage(value: unknown): number | null {
  const parsed = number(value);
  return parsed != null && parsed >= 0 && parsed <= 100 ? parsed : null;
}

function parseBuildKey(key: string, data: Row) {
  const parts = key.split("_").map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isSafeInteger(part) || part <= 0)) {
    return null;
  }
  const [character, weapon, trait] = parts;
  if (
    (data.buildKey != null && data.buildKey !== key) ||
    (data.characterNum != null && data.characterNum !== character) ||
    (data.weaponCode != null && data.weaponCode !== weapon) ||
    (data.bestWeapon != null && data.bestWeapon !== weapon) ||
    (data.traitCode != null && data.traitCode !== trait) ||
    (data.traitCore != null && data.traitCore !== trait)
  )
    return null;
  return { character, weapon, trait };
}

function normalizeRadar(value: unknown): CharacterRadar | null {
  const data = row(value);
  const skillFirepower = percentage(data.skillFirepower);
  const basicAttackDPS = percentage(data.basicAttackDPS);
  const ccContribution = percentage(data.ccContribution);
  const visionControl = percentage(data.visionControl);
  const killDecisiveness = percentage(data.killDecisiveness);
  const survivability = percentage(data.survivability);
  if (
    skillFirepower == null ||
    basicAttackDPS == null ||
    ccContribution == null ||
    visionControl == null ||
    killDecisiveness == null ||
    survivability == null
  )
    return null;
  return {
    skillFirepower,
    basicAttackDPS,
    ccContribution,
    visionControl,
    killDecisiveness,
    survivability,
  };
}

function normalizeTacticalSkills(value: unknown): TacticalSkillItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const skills = value.flatMap((entry): TacticalSkillItem[] => {
    const item = row(entry);
    const code = number(item.code);
    const games = number(item.games);
    const pickRate = percentage(item.pickRate);
    const winRate = percentage(item.winRate);
    if (
      code == null ||
      !Number.isSafeInteger(code) ||
      code <= 0 ||
      games == null ||
      games <= 0 ||
      pickRate == null ||
      winRate == null
    )
      return [];
    return [
      {
        code,
        games,
        pickRate,
        winRate,
        avgRank: number(item.avgRank) ?? undefined,
        avgRp: number(item.avgRp) ?? undefined,
        avgInGameRp: number(item.avgInGameRp) ?? undefined,
        avgLevel: number(item.avgLevel) ?? undefined,
        maxLevel: number(item.maxLevel) ?? undefined,
      },
    ];
  });
  return skills.length > 0 ? skills : undefined;
}

function matchups(value: unknown, favorable: boolean): CharacterMatchup[] {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((value): CharacterMatchup[] => {
      const item = row(value);
      const characterNum = number(item.characterNum ?? item.targetCharacter);
      const advantageDelta = number(item.advantageDelta);
      if (
        !characterNum ||
        advantageDelta == null ||
        (favorable ? advantageDelta <= 0 : advantageDelta >= 0)
      )
        return [];
      return [
        {
          characterNum,
          characterName: text(item.characterName),
          advantageDelta,
          games: number(item.games ?? item.encounters),
          winRate: percentage(item.winRate ?? item.killRate),
          summary: text(item.summary) || null,
        },
      ];
    })
    .sort((a, b) =>
      favorable ? b.advantageDelta - a.advantageDelta : a.advantageDelta - b.advantageDelta
    )
    .slice(0, 3);
}

function resilience(value: unknown): CharacterResilience | null {
  if (!value) return null;
  const data = row(value);
  const grade = text(data.resilienceGrade);
  const style = text(data.styleTag ?? data.clutchStyle);
  return {
    grade: ["S", "A", "B", "C", "D"].includes(grade)
      ? (grade as CharacterResilience["grade"])
      : null,
    style: ["CLUTCH_CARRY", "SURVIVAL_RUNNER", "TACTICAL_BALANCED", "VULNERABLE"].includes(style)
      ? (style as CharacterResilience["style"])
      : null,
    totalGames: number(data.totalGames),
    crisisGames: number(data.crisisGames),
    revivedSurvivalRate: percentage(data.revivedSurvivalRate),
    killPaceChangeRate: number(data.killPaceChangeRate),
    clutchDefenseRate: percentage(data.clutchDefenseRate),
    crisisKillsPerGame: number(data.crisisKillsPerGame),
    saviorPerGame: number(data.saviorPerGame),
    escapeRate: percentage(data.escapeRate),
  };
}

const MATERIAL_CODES = {
  forceCore: 401401,
  meteorite: 401209,
  treeOfLife: 401208,
  mythril: 401304,
  bloodPack: 401403,
};

function normalizePower(data: Row): CharacterLabBuild["power"] {
  const curve = row(data.powerCurve);
  const phases = row(curve.killPaceByPhase ?? curve);
  const phasePoints = POWER_PHASES.map((phase) => ({
    phase,
    value: number(phases[phase]) ?? number(row(phases[phase]).killPace),
  }));
  const shares = row(curve.killShareByDay);
  const dailyPoints = ["day1", "day2", "day3", "day4Plus"].map((phase) => ({
    phase,
    value: percentage(shares[phase]),
  }));
  return dailyPoints.some((point) => point.value != null) &&
    !phasePoints.some((point) => point.value != null)
    ? { metric: "killShare", points: dailyPoints }
    : { metric: "killPace", points: phasePoints };
}

/** Competition ranks (1, 1, 3). Compare only measured, sampled builds of the same metric. */
export function rankCharacterBuildPower(
  builds: Pick<CharacterLabBuild, "buildKey" | "sampleGames" | "power">[]
): Map<string, CharacterPowerRank[]> {
  const cohorts = new Map<string, Array<{ buildKey: string; value: number }>>();
  for (const build of builds) {
    if (build.sampleGames <= 0) continue;
    for (const point of build.power.points) {
      if (point.value == null || !Number.isFinite(point.value) || point.value < 0) continue;
      const key = `${build.power.metric}:${point.phase}`;
      const cohort = cohorts.get(key) ?? [];
      cohort.push({ buildKey: build.buildKey, value: point.value });
      cohorts.set(key, cohort);
    }
  }
  const ranks = new Map<string, { rank: number; total: number }>();
  for (const [phase, cohort] of cohorts) {
    cohort.sort((a, b) => b.value - a.value);
    let rank = 1;
    cohort.forEach((entry, index) => {
      if (index > 0 && entry.value !== cohort[index - 1].value) rank = index + 1;
      ranks.set(`${entry.buildKey}:${phase}`, { rank, total: cohort.length });
    });
  }
  return new Map(
    builds.map((build) => [
      build.buildKey,
      build.power.points.map(({ phase }) => ({
        phase,
        ...(ranks.get(`${build.buildKey}:${build.power.metric}:${phase}`) ?? {
          rank: null,
          total: 0,
        }),
      })),
    ])
  );
}

/** Share the same main-trait eligibility rule between the ranking cohort and chart. */
export function isMainstreamPowerBuild(sampleGames: number, pickRate: number | null | undefined) {
  return (
    Number.isFinite(sampleGames) &&
    sampleGames >= 10 &&
    pickRate != null &&
    Number.isFinite(pickRate) &&
    pickRate >= 10 &&
    pickRate <= 100
  );
}

/** Rank mainstream main-trait builds across the snapshot before selecting a character for RSC. */
export function createCharacterPowerRankIndex(labData: unknown) {
  const builds = Object.entries(row(labData)).flatMap(([key, value]) => {
    const data = row(value);
    const identity = parseBuildKey(key, data);
    if (!identity) return [];
    return [
      {
        buildKey: key,
        weaponKey: `${identity.character}_${identity.weapon}`,
        sampleGames: number(data.sampleGames) ?? 0,
        power: normalizePower(data),
      },
    ];
  });
  // Count every sampled main trait, including rare traits and builds without power measurements.
  const weaponTotalGames = new Map<string, number>();
  for (const build of builds) {
    if (build.sampleGames <= 0) continue;
    weaponTotalGames.set(
      build.weaponKey,
      (weaponTotalGames.get(build.weaponKey) ?? 0) + build.sampleGames
    );
  }
  return rankCharacterBuildPower(
    builds.filter((build) => {
      const total = weaponTotalGames.get(build.weaponKey) ?? 0;
      const pickRate = total > 0 ? (build.sampleGames / total) * 100 : 0;
      return isMainstreamPowerBuild(build.sampleGames, pickRate);
    })
  );
}

/** Only exact-build aggregates are recommendations; weapon-wide signatures stay separate. */
function normalizeCompositions(
  value: unknown,
  buildKey: string,
  characterNum: number,
  weaponCode: number
): CharacterBuildComposition[] {
  if (!Array.isArray(value)) return [];
  const compositions = new Map<string, CharacterBuildComposition>();
  for (const entry of value) {
    const data = row(entry);
    if (data.buildKey !== buildKey || !Array.isArray(data.members)) continue;
    const members = data.members.map((value) => {
      const member = row(value);
      return { characterNum: number(member.characterNum), weaponCode: number(member.weaponCode) };
    });
    const games = number(data.games);
    const adjustedResidual = number(data.adjustedResidual);
    if (
      members.length !== 3 ||
      new Set(members.map((member) => member.characterNum)).size !== 3 ||
      members.some(
        (member) =>
          !Number.isSafeInteger(member.characterNum) ||
          member.characterNum! <= 0 ||
          !Number.isSafeInteger(member.weaponCode) ||
          member.weaponCode! <= 0
      ) ||
      !members.some(
        (member) => member.characterNum === characterNum && member.weaponCode === weaponCode
      ) ||
      games == null ||
      games <= 0 ||
      adjustedResidual == null
    )
      continue;
    const canonical = (members as CharacterBuildComposition["members"]).sort(
      (a, b) => a.characterNum - b.characterNum || a.weaponCode - b.weaponCode
    );
    const compositionKey = canonical
      .map((member) => `${member.characterNum}_${member.weaponCode}`)
      .join("-");
    compositions.set(compositionKey, {
      compositionKey,
      members: canonical,
      games,
      adjustedResidual,
    });
  }
  return [...compositions.values()].sort(
    (a, b) => b.adjustedResidual - a.adjustedResidual || b.games - a.games
  );
}

export function normalizeCharacterLabData(
  characterNum: number,
  labData: unknown,
  resilienceData: unknown,
  patch = CHARACTER_LAB_PATCH,
  powerRanks = createCharacterPowerRankIndex(labData)
): CharacterLabData {
  const lab = row(labData);
  const team = row(resilienceData);
  const builds = Object.entries(lab)
    .flatMap(([key, value]): CharacterLabBuild[] => {
      const data = row(value);
      const identity = parseBuildKey(key, data);
      if (!identity || identity.character !== characterNum) return [];
      const { character, weapon, trait } = identity;
      const sampleGames = number(data.sampleGames) ?? 0;
      const curve = row(data.powerCurve);
      const power = normalizePower(data);
      const recommendations = row(data.kioskRecommendations);
      const firstMaterials = Array.isArray(data.firstMaterialOptions)
        ? data.firstMaterialOptions.map(row)
        : [];
      const matchupData = row(data.matchups);
      const teamRow = row(team[key]);
      const matchingTeam = parseBuildKey(key, teamRow);
      return [
        {
          buildKey: key,
          characterNum: character,
          weaponCode: weapon,
          traitCode: trait,
          traitName: text(data.traitName),
          sampleGames,
          winRate: percentage(data.winRate),
          earlyDeathRate: percentage(data.earlyDeathRate ?? curve.earlyElimRate),
          averageRank: number(data.averageRank),
          radar: normalizeRadar(data.radar),
          kiosk: KIOSK_MATERIALS.map((material) => {
            const recommendation = row(recommendations[material]);
            const id = number(recommendation.id);
            const first = firstMaterials.find(
              (option) => option.materialCode === MATERIAL_CODES[material]
            );
            const count = number(first?.sampleCount);
            return {
              material,
              item:
                id && text(recommendation.name) ? { id, name: text(recommendation.name) } : null,
              pickRate:
                percentage(recommendation.pickRate) ??
                (count != null && sampleGames > 0
                  ? Math.min(100, (count / sampleGames) * 100)
                  : null),
              winRate: percentage(recommendation.winRate) ?? percentage(first?.winRate),
              sampleGames: count,
            };
          }),
          power: { ...power, ranks: powerRanks.get(key) ?? [] },
          compositions: normalizeCompositions(data.recommendedCompositions, key, character, weapon),
          counters: matchups(matchupData.counters ?? data.nemesisMatchups, false),
          prey: matchups(matchupData.prey ?? data.favoredMatchups, true),
          resilience: matchingTeam ? resilience(team[key]) : null,
          traitSubStats: data.traitSubStats
            ? (data.traitSubStats as Record<number, TraitSubStatItem>)
            : undefined,
          tacticalSkills: normalizeTacticalSkills(data.tacticalSkills),
          weaponTacticalSkills: normalizeTacticalSkills(data.weaponTacticalSkills),
        },
      ];
    })
    .sort((a, b) => b.sampleGames - a.sampleGames || a.buildKey.localeCompare(b.buildKey));
  return { patch, builds };
}

/** Never carry a trait from a different weapon into the active build. */
export function selectCharacterLabBuild(
  builds: CharacterLabBuild[],
  weapon: number | null,
  trait: number | null
) {
  const options = builds.filter((build) => build.weaponCode === weapon);
  return options.find((build) => build.traitCode === trait) ?? options[0] ?? null;
}
