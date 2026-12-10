import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { bundledSeasonSnapshot } from "./bundled-season-snapshot.mjs";
import { changeStrength, changesForWeapon, directFeatures } from "./patch-forecast-features.mjs";
import { frontend, loadSource, readJson } from "./patch-forecast-source.mjs";

const { computeMetaScores, getMetaRankingKey, assignTier } = loadSource(
  "features/rankings/components/utils.ts"
);
const { getAverageRP, hasComparableRP } = loadSource("features/synergy/lib/rpMetric.ts");
const { collapseWeaponAgnosticRows, WEAPON_AGNOSTIC_SENTINEL } =
  loadSource("features/character/lib/weaponAgnostic.ts");
const { expandCumulativeTier } = loadSource("features/character/lib/tier.ts");
const diamondPlus = new Set(expandCumulativeTier("DIAMOND_PLUS"));
const { PRESEASON_PATCHES } = loadSource("data/patch-notes.ts");
const { comparePatchVersionsDescending } = loadSource("features/patches/lib/publicPatchVersion.ts");

export { getMetaRankingKey, hasComparableRP };
export const comparePatches = (a, b) => comparePatchVersionsDescending(b, a);
export const metrics = {
  winRate: "deltaWinRate",
  top3Rate: "deltaTop3Rate",
  pickRate: "deltaPickRate",
  averageRP: "deltaAverageRP",
  metaScore: "deltaMetaScore",
};
const snapshotsRoot = resolve(frontend, "public/data/season-stats");
const manifest = bundledSeasonSnapshot(snapshotsRoot, loadSource("data/season-stats-snapshot.json"));
const snapshotDirectory = resolve(snapshotsRoot, manifest.version);
const weaponItemTypes = readJson(resolve(frontend, "const/weaponItemTypeMap.json"));
const indirectHistory = readJson(resolve(frontend, "scripts/data/patch-indirect-history.json"));
// Bows, firearms, thrown weapons, guitar, camera and arcana use the ranged trait effects.
const rangedWeapons = new Set([5, 6, 7, 8, 9, 10, 11, 22, 23, 24]);
const minGames = 100;
// Primary roles from characterMap.ts as published before each patch opened.
const roleHistory = readJson(resolve(frontend, "scripts/data/patch-role-history.json"));
const minGamesForTierGap = 20;
const roleNames = ["tanks", "warriors", "assassins", "skilldealers", "rangers", "supports"];

// The task document and the archived app use different B/C boundaries.
function tierFromTask(score) {
  if (score >= 0.8) return "S";
  if (score >= 0.3) return "A";
  if (score >= -0.2) return "B";
  if (score >= -0.7) return "C";
  return "D";
}

export function rankMetrics(rows, tierForScore) {
  const scores = computeMetaScores(rows);
  return rows.map((row) => {
    const metaScore = scores.get(getMetaRankingKey(row));
    return { ...row, metaScore, tier: tierForScore(metaScore) };
  });
}

export function aggregateStats(raw, patch, tierForScore = tierFromTask) {
  const pooled = new Map();
  const tierGames = { DIAMOND: 0, METEORITE: 0, MITHRIL: 0 };
  let poolRP = 0;
  const eligible = raw.filter((row) => diamondPlus.has(row.tier) && row.totalGames > 0);
  for (const row of collapseWeaponAgnosticRows(eligible, (row) => row.tier)) {
    const bestWeapon = row.bestWeapon ?? 0;
    const key = getMetaRankingKey({ ...row, bestWeapon });
    const total = pooled.get(key) ?? {
      characterNum: row.characterNum,
      bestWeapon,
      totalGames: 0,
      totalRP: 0,
      totalTop3: 0,
      totalWins: 0,
      byTier: {},
    };
    for (const field of ["totalGames", "totalRP", "totalTop3", "totalWins"])
      total[field] += row[field];
    const tier = (total.byTier[row.tier] ??= { games: 0, rp: 0 });
    tier.games += row.totalGames;
    tier.rp += row.totalRP;
    tierGames[row.tier] += row.totalGames;
    poolRP += row.totalRP;
    pooled.set(key, total);
  }
  const games = tierGames.DIAMOND + tierGames.METEORITE + tierGames.MITHRIL;
  if (!games) return [];
  const cohort = {
    cohortMeanRP: getAverageRP(poolRP, games, patch, "DIAMOND_PLUS"),
    cohortMithrilShare: tierGames.MITHRIL / games,
    cohortMeteoriteShare: tierGames.METEORITE / games,
  };
  const rows = Array.from(pooled.values(), (row) => {
    const { characterNum, bestWeapon, totalWins, totalTop3, totalRP, totalGames, byTier } = row;
    const { MITHRIL: mithril, DIAMOND: diamond } = byTier;
    const charMithrilShare = (mithril?.games ?? 0) / totalGames;
    const highTierRPGap =
      mithril?.games >= minGamesForTierGap && diamond?.games >= minGamesForTierGap
        ? getAverageRP(mithril.rp, mithril.games, patch, "MITHRIL") -
          getAverageRP(diamond.rp, diamond.games, patch, "DIAMOND")
        : 0;
    return {
      characterNum,
      bestWeapon,
      totalGames,
      winRate: (100 * totalWins) / totalGames,
      top3Rate: (100 * totalTop3) / totalGames,
      pickRate: (100 * totalGames) / games,
      averageRP: getAverageRP(totalRP, totalGames, patch, "DIAMOND_PLUS"),
      cohort,
      charMithrilShare,
      mithrilSkew: charMithrilShare - cohort.cohortMithrilShare,
      highTierRPGap,
    };
  });
  return rankMetrics(rows, tierForScore);
}

export function consecutive(prev, next) {
  const [major, minor] = prev.split(".").map(Number);
  return next === `${major}.${minor + 1}`;
}

function assertPatch(patch) {
  if (!/^\d+\.\d+$/.test(patch) || PRESEASON_PATCHES.has(patch)) {
    throw new Error(`Invalid or excluded stats patch: ${patch}`);
  }
}

function loadRoles() {
  const roles = new Map();
  const weaponCodes = new Map();
  for (const name of roleNames) {
    const { characters, generatedAt } = readJson(
      resolve(frontend, "public/data/lab", name + ".json")
    );
    for (const { characterCode, weapon, weaponName } of characters) {
      roles.set(getMetaRankingKey({ characterNum: characterCode, bestWeapon: weapon }), {
        name,
        generatedAt,
      });
      weaponCodes.set(weaponName.replaceAll(" ", ""), weapon);
    }
  }
  return { roles, weaponCodes };
}

function primaryRolesAt(patch) {
  const roles = new Map();
  for (const revision of roleHistory) {
    if (comparePatches(revision.fromPatch, patch) > 0) break;
    for (const [role, keys] of Object.entries(revision.roles)) {
      for (const key of keys) roles.set(key, role);
    }
  }
  return roles;
}

export function roleFeatures(role, direct) {
  const features = {};
  for (const name of roleNames) {
    const key = `role${name[0].toUpperCase()}${name.slice(1)}`;
    features[key] = Number(role === name);
    features[key + "Strength"] = role === name ? direct.netStrength : 0;
  }
  features.roleRangersMasteryBasicAmp = role === "rangers" ? direct.masteryBasicAmp : 0;
  return features;
}

// Count each peer change once within a role even if several of its weapons share that role.
function rolePressure(inputs) {
  const members = new Map();
  for (const { labRole: role, prev, changes } of inputs) {
    if (!role) continue;
    if (!members.has(role)) members.set(role, new Map());
    const group = members.get(role);
    const unique = group.get(prev.characterNum) ?? new Set();
    for (const change of changes) unique.add(change);
    group.set(prev.characterNum, unique);
  }
  const pressures = new Map();
  for (const [role, group] of members) {
    const scores = [...group].map(([code, changes]) => [
      code,
      [...changes].reduce((sum, change) => sum + changeStrength(change), 0),
    ]);
    const total = scores.reduce((sum, [, score]) => sum + score, 0);
    pressures.set(role, new Map(scores.map(([code, score]) => [code, total - score])));
  }
  return pressures;
}

function readBuildRows(build, prevPatch, characterNum, cache) {
  assertPatch(prevPatch);
  if (!Number.isSafeInteger(characterNum) || characterNum <= 0)
    throw new Error("Invalid character number");
  const file = resolve(snapshotDirectory, "builds", build, `${prevPatch}-${characterNum}.json.gz`);
  if (cache?.has(file)) return cache.get(file);
  if (!existsSync(file)) return [];
  const data = JSON.parse(gunzipSync(readFileSync(file)).toString("utf8"));
  const rows = build === "skills" ? data.tactical : data;
  cache?.set(file, rows);
  return rows;
}

function readBuildPickRates(build, prevPatch, characterNum, weaponCode, range, cache) {
  const rows = readBuildRows(build, prevPatch, characterNum, cache);
  const rates = new Map();
  // All three compact formats store the selected codes from index 2 up to the game count.
  const gamesIndex = build === "skills" ? 3 : 7;
  let totalGames = 0;
  for (const row of rows) {
    if (!diamondPlus.has(row[0])) continue;
    const weapon = build === "equipment" ? weaponItemTypes[row[2]] : row[1];
    if (weaponCode !== WEAPON_AGNOSTIC_SENTINEL && weapon !== weaponCode) continue;
    const games = row[gamesIndex];
    totalGames += games;
    // For pooled weapons a conditional trait uses only matching games in its numerator.
    if (range && (rangedWeapons.has(weapon) ? "ranged" : "melee") !== range) continue;
    for (const code of new Set(row.slice(2, gamesIndex))) {
      if (code > 0) rates.set(code, (rates.get(code) ?? 0) + games);
    }
  }
  if (!totalGames) return new Map();
  for (const [code, games] of rates) rates.set(code, games / totalGames);
  return rates;
}

export function readEquipmentPickRates(prevPatch, characterNum, weaponCode) {
  return readBuildPickRates("equipment", prevPatch, characterNum, weaponCode);
}

export function readTraitPickRates(prevPatch, characterNum, weaponCode, range) {
  return readBuildPickRates("traits", prevPatch, characterNum, weaponCode, range);
}

export function readTacticalPickRates(prevPatch, characterNum, weaponCode) {
  return readBuildPickRates("skills", prevPatch, characterNum, weaponCode);
}

function addStrength(strengths, code, change) {
  strengths.set(code, (strengths.get(code) ?? 0) + changeStrength(change));
}

function strengthsByCode(changes, key) {
  const strengths = new Map();
  for (const change of changes) addStrength(strengths, change[key], change);
  return strengths;
}

function itemOverrides(changes) {
  if (!Array.isArray(changes)) throw new Error("--items expects a JSON array of item changes");
  for (const change of changes) {
    if (
      !Number.isSafeInteger(change?.itemCode) ||
      change.itemCode <= 0 ||
      !["buff", "nerf", "rework"].includes(change.changeType) ||
      (change.valueSummary != null && typeof change.valueSummary !== "string")
    ) {
      throw new Error(
        "Invalid --items entry: expected itemCode, changeType and optional valueSummary"
      );
    }
  }
  return strengthsByCode(changes, "itemCode");
}

function indirectFeaturesForPatch(patch, prevPatch, itemChanges, catalog) {
  const history = indirectHistory[patch];
  const traitGroups = new Map();
  for (const change of history?.traits ?? []) {
    if (!traitGroups.has(change.range)) traitGroups.set(change.range, new Map());
    for (const code of change.traitCodes) addStrength(traitGroups.get(change.range), code, change);
  }
  const tactical = strengthsByCode(history?.tacticalSkills ?? [], "skillCode");
  const weapons = strengthsByCode(history?.weaponSkills ?? [], "weaponCode");
  // History replaces the old rounded 12.4–12.7 archive. CLI entries replace history by item.
  const items = new Map([
    ...strengthsByCode(history?.items ?? [], "itemCode"),
    ...itemOverrides(itemChanges),
  ]);

  // Reuse decoded rows across weapons for this input patch only; omit the large skill orders.
  const buildRows = new Map();
  return ({ characterNum, bestWeapon }, indirect) => {
    function exposure(strengths, build, range) {
      if (!strengths.size) return 0;
      const rates = readBuildPickRates(
        build,
        prevPatch,
        characterNum,
        bestWeapon,
        range,
        buildRows
      );
      catalog?.collect(indirect, build, range, (code) => rates.has(code));
      let sum = 0;
      for (const [code, strength] of strengths) sum += (rates.get(code) ?? 0) * strength;
      return sum;
    }
    catalog?.collect(indirect, "weaponSkills", undefined, (code) => code === bestWeapon);
    let traitExposure = 0;
    for (const [range, strengths] of traitGroups) {
      traitExposure += exposure(strengths, "traits", range);
    }
    return {
      traitExposure,
      tacticalExposure: exposure(tactical, "skills"),
      weaponSkillStrength: weapons.get(bestWeapon) ?? 0,
      itemExposure: exposure(items, "equipment"),
    };
  };
}

// Preserve individual exposures for the UI even when buffs and nerfs cancel in the model.
export function indirectChangeCatalog(patch, itemChanges = []) {
  const history = indirectHistory[patch] ?? {};
  const overrides = new Set(itemChanges.map((item) => item.itemCode));
  const items = [
    ...(history.items ?? []).filter((item) => !overrides.has(item.itemCode)),
    ...itemChanges,
  ];
  const groups = new Map();
  const changes = [];
  function record(category, codes, change) {
    const name = change.name ?? String(codes[0]);
    const key = JSON.stringify([category, name, change.range]);
    let group = groups.get(key);
    if (!group) {
      group = { index: changes.length, category, codes: new Set(), range: change.range };
      groups.set(key, group);
      changes.push({ category, name, code: codes[0], diffs: [] });
    }
    for (const code of codes) group.codes.add(code);
    const diffs = changes[group.index].diffs;
    if (
      !diffs.some((diff) => diff.stat === change.stat && diff.valueSummary === change.valueSummary)
    ) {
      diffs.push({
        stat: change.stat,
        valueSummary: change.valueSummary,
        changeType: change.changeType,
      });
    }
  }
  for (const change of history.traits ?? []) record("traits", change.traitCodes, change);
  for (const change of history.tacticalSkills ?? []) record("skills", [change.skillCode], change);
  for (const change of history.weaponSkills ?? [])
    record("weaponSkills", [change.weaponCode], change);
  for (const change of items) record("equipment", [change.itemCode], change);

  return {
    changes,
    collect(indices, category, range, matches) {
      for (const group of groups.values()) {
        if (
          group.category === category &&
          group.range === range &&
          [...group.codes].some(matches)
        ) {
          indices.push(group.index);
        }
      }
    },
  };
}

export function createDataset(tierScale = "task") {
  if (!["app", "task"].includes(tierScale)) throw new Error("Expected --tier-scale app or task");
  const tierForScore = tierScale === "app" ? assignTier : tierFromTask;
  const directory = resolve(snapshotDirectory, "stats");
  const patches = manifest.statsPatches
    .filter((patch) => !PRESEASON_PATCHES.has(patch))
    .sort(comparePatches);
  const { roles, weaponCodes } = loadRoles();
  const snapshots = new Map();
  const pairs = new Map();

  function snapshot(patch) {
    if (!patches.includes(patch))
      throw new Error(`No local stats for ${patch} in ${manifest.version}`);
    if (!snapshots.has(patch)) {
      snapshots.set(
        patch,
        aggregateStats(readJson(resolve(directory, patch + ".json")), patch, tierForScore)
      );
    }
    return snapshots.get(patch);
  }

  function baseline(patch, explicit) {
    assertPatch(patch);
    const prev = explicit ?? patches.filter((p) => comparePatches(p, patch) < 0).at(-1);
    if (!prev || !patches.includes(prev) || comparePatches(prev, patch) >= 0) {
      throw new Error(
        `An earlier local stats patch is required for ${patch} (previous: ${prev ?? "none"})`
      );
    }
    return prev;
  }

  // Prediction inputs have no dependency on the target stats or eligible target roster.
  function inputs(patch, previousPatch, itemChanges = [], catalog) {
    assertPatch(patch);
    const prevPatch = baseline(patch, previousPatch);
    const indirectFeatures = indirectFeaturesForPatch(patch, prevPatch, itemChanges, catalog);
    const path = `data/${patch}.ts`;
    if (!existsSync(resolve(frontend, "src", path)))
      throw new Error(`Missing patch notes: ${path}`);
    const notes = new Map();
    for (const note of loadSource(path).PATCH_NOTES) {
      notes.set(note.characterCode, [...(notes.get(note.characterCode) ?? []), ...note.changes]);
    }
    // These lab roles were published after seasons 10–11. Only use them once available.
    const asOf = manifest.patches
      .filter((p) => comparePatches(p.version, patch) <= 0)
      .sort((a, b) => comparePatches(b.version, a.version))[0]?.startDate;
    const patchMinor = Number(patch.split(".")[1]);
    const prevPrevPatch = patches[patches.indexOf(prevPatch) - 1];
    const earlierCohort =
      prevPrevPatch && consecutive(prevPrevPatch, prevPatch)
        ? snapshot(prevPrevPatch)[0]?.cohort
        : null;
    const primaryRoles = primaryRolesAt(patch);
    const rows = snapshot(prevPatch).map((prev) => {
      const labRole = roles.get(getMetaRankingKey(prev));
      const publishedLabRole = labRole && asOf >= labRole.generatedAt ? labRole.name : null;
      return {
        prev,
        labRole: publishedLabRole,
        role:
          publishedLabRole ??
          primaryRoles.get(`${prev.characterNum}_${prev.bestWeapon}`) ??
          primaryRoles.get(`*_${prev.bestWeapon}`) ??
          null,
        changes: changesForWeapon(notes.get(prev.characterNum) ?? [], prev.bestWeapon, weaponCodes),
      };
    });
    const pressures = rolePressure(rows);
    return rows.map(({ prev, role, labRole, changes }) => {
      const direct = directFeatures(changes);
      const indirect = catalog ? [] : undefined;
      return {
        indirect,
        patch,
        prevPatch,
        prev,
        role,
        direct: changes.length > 0,
        features: {
          ...direct,
          ...roleFeatures(role, direct),
          patchMinor,
          cohortMithrilShare: prev.cohort.cohortMithrilShare,
          cohortMeteoriteShare: prev.cohort.cohortMeteoriteShare,
          deltaCohortMithrilShare: earlierCohort
            ? prev.cohort.cohortMithrilShare - earlierCohort.cohortMithrilShare
            : 0,
          charMithrilShare: prev.charMithrilShare,
          mithrilSkew: prev.mithrilSkew,
          highTierRPGap: prev.highTierRPGap,
          prevWinRate: prev.winRate,
          prevTop3Rate: prev.top3Rate,
          prevPickRate: prev.pickRate,
          prevAverageRP: prev.averageRP,
          prevMetaScore: prev.metaScore,
          logTotalGames: Math.log1p(prev.totalGames),
          rolePressure: pressures.get(labRole)?.get(prev.characterNum) ?? 0,
          ...indirectFeatures(prev, indirect),
        },
      };
    });
  }

  function observations(patch) {
    if (pairs.has(patch)) return pairs.get(patch);
    const prev = baseline(patch);
    if (!consecutive(prev, patch))
      throw new Error(`No consecutive local stats for ${prev} → ${patch}`);
    const actual = new Map(snapshot(patch).map((row) => [getMetaRankingKey(row), row]));
    const rows = [];
    for (const input of inputs(patch, prev)) {
      const next = actual.get(getMetaRankingKey(input.prev));
      if (!next || next.totalGames < minGames || input.prev.totalGames < minGames) continue;
      const targets = Object.fromEntries(
        Object.entries(metrics).map(([metric, target]) => [
          target,
          next[metric] - input.prev[metric],
        ])
      );
      if (!hasComparableRP(patch, prev)) targets.deltaAverageRP = null;
      targets.excessDeltaRP =
        targets.deltaAverageRP == null
          ? null
          : targets.deltaAverageRP - (next.cohort.cohortMeanRP - input.prev.cohort.cohortMeanRP);
      rows.push({ ...input, next, targets });
    }
    pairs.set(patch, rows);
    return rows;
  }

  function trainingBefore(patch, previousPatch) {
    return patches
      .filter(
        (next, i) =>
          i > 0 &&
          comparePatches(next, patch) < 0 &&
          (!previousPatch || comparePatches(next, previousPatch) <= 0) &&
          consecutive(patches[i - 1], next)
      )
      .flatMap(observations);
  }

  return {
    version: manifest.version,
    tierScale,
    tierForScore,
    baseline,
    inputs,
    observations,
    trainingBefore,
  };
}
