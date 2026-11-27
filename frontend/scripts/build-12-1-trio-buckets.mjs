import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// From frontend/: node scripts/build-12-1-trio-buckets.mjs
const frontend = fileURLToPath(new URL("../", import.meta.url));
const bucketRoot = join(frontend, "public/data/trio-builder");
const legacyBucketDirectory = "public/data/trio-builder/112fc7e895c04959";
const manifestPath = join(frontend, "src/data/trio-builder-snapshot.json");
const powerCohortPath = join(frontend, "src/data/trio-power-cohort.json");
const patches = ["12.1", "12.2", "12.3"];
const minPowerGames = 10;
const minNetRp = -150;
const maxNetRp = 350;
const estimatedEntryCost = 40;

function isNormalRp({ avgNetRp, avgEntryCost }) {
  return avgNetRp >= minNetRp && avgNetRp <= maxNetRp &&
    avgEntryCost >= -50 && avgEntryCost <= 150;
}

async function readJson(path) {
  return JSON.parse(await readFile(join(frontend, path), "utf8"));
}

function compareMembers(a, b) {
  return a.character - b.character || a.weapon - b.weapon;
}

const weapons = await readJson("const/characterBestWeapons.json");
const membersBySourceKey = new Map();
const buckets = new Map();
for (const [characterKey, entries] of Object.entries(weapons)) {
  const character = Number(characterKey);
  for (const { weaponCode: weapon } of entries) {
    const anchor = `${character}-${weapon}`;
    membersBySourceKey.set(`${character}_${weapon}`, { character, weapon, anchor });
    buckets.set(anchor, []);
  }
}

const mergedMap = new Map();
for (const name of await readdir(join(frontend, legacyBucketDirectory))) {
  if (!name.endsWith(".json")) continue;
  const { version, itemCount, items } = await readJson(join(legacyBucketDirectory, name));
  assert(version === 1 && Array.isArray(items) && itemCount === items.length, `Invalid legacy bucket: ${name}`);
  for (const tuple of items) {
    assert(
      Array.isArray(tuple) && tuple.length === 10 && tuple.every(Number.isFinite),
      `Invalid legacy tuple: ${name}`
    );
    const [c1, w1, c2, w2, c3, w3, games, wins, totalRP, rankSum] = tuple;
    const members = [`${c1}_${w1}`, `${c2}_${w2}`, `${c3}_${w3}`].map((key) =>
      membersBySourceKey.get(key)
    );
    if (members.some((member) => !member)) continue;

    members.sort(compareMembers);
    const key = members.map(({ anchor }) => anchor).join("|");
    const existing = mergedMap.get(key);
    // Each trio is present in all three of its member buckets.
    if (existing) {
      assert(
        existing.games === games && existing.wins === wins &&
          existing.totalRP === totalRP && existing.rankSum === rankSum,
        `Conflicting legacy team totals: ${key}`
      );
      continue;
    }
    mergedMap.set(key, { members, games, wins, totalRP, rankSum });
  }
}
const legacyTrioCount = mergedMap.size;
assert(legacyTrioCount > 0, "The legacy buckets returned no valid trio results");

const detailMap = new Map();
let correctedCandidates = 0;
let patchGames = 0;
for (const patch of patches) {
  const source = await readJson(`public/data/${patch}/trio-synergy.json`);
  const patchTrios = new Map();
  for (const [duoKey, { duoKey: rowKey, bestThirdPicks }] of Object.entries(source)) {
    assert.equal(duoKey, rowKey, "Duo key mismatch");
    const duo = duoKey.split("-").map((key) => membersBySourceKey.get(key));
    assert(duo.length === 2 && duo.every(Boolean), `Invalid duo: ${duoKey}`);
    assert(Array.isArray(bestThirdPicks), `Missing candidates: ${duoKey}`);

    for (const stat of bestThirdPicks) {
      const {
        candidateKey, characterNum, bestWeapon, games, wins,
        avgNetRp, avgInGameRp, avgEntryCost, avgRank, rankCounts, dayKills,
      } = stat;
      const candidate = membersBySourceKey.get(candidateKey);
      assert(
        candidate && candidate.character === characterNum && candidate.weapon === bestWeapon,
        `Invalid candidate: ${duoKey} / ${candidateKey}`
      );
      const members = [...duo, candidate].sort(compareMembers);
      const key = members.map(({ anchor }) => anchor).join("|");
      assert(new Set(members.map(({ character }) => character)).size === 3, `Invalid trio: ${key}`);
      assert(Number.isSafeInteger(games) && games > 0, `Invalid games: ${key}`);
      assert(Number.isSafeInteger(wins) && wins >= 0 && wins <= games, `Invalid wins: ${key}`);
      assert(Number.isFinite(avgRank) && avgRank >= 1 && avgRank <= 8, `Invalid rank: ${key}`);
      assert([avgNetRp, avgInGameRp, avgEntryCost].every(Number.isFinite), `Invalid RP: ${key}`);
      const rankSum = Math.round(avgRank * games);
      assert(
        Array.isArray(rankCounts) &&
          rankCounts.length === 8 &&
          rankCounts.every((count) => Number.isSafeInteger(count) && count >= 0) &&
          rankCounts.reduce((sum, count) => sum + count, 0) === games,
        `Invalid rank counts: ${key}`
      );
      assert(
        Array.isArray(dayKills) &&
          dayKills.length === 4 &&
          dayKills.every((kills) => Number.isFinite(kills) && kills >= 0),
        `Invalid day kills: ${key}`
      );

      let trio = patchTrios.get(key);
      if (!trio) {
        trio = { members, games, wins, rankSum, rankCounts, dayKills, rpByCandidate: new Map() };
        patchTrios.set(key, trio);
      }
      assert(
        trio.games === games &&
          trio.wins === wins &&
          trio.rankSum === rankSum &&
          rankCounts.every((count, index) => count === trio.rankCounts[index]) &&
          dayKills.every((kills, index) => kills === trio.dayKills[index]),
        `Conflicting team totals: ${key}`
      );
      assert(!trio.rpByCandidate.has(candidate), `Duplicate candidate: ${key} / ${candidateKey}`);
      trio.rpByCandidate.set(candidate, { avgNetRp, avgInGameRp, avgEntryCost });
    }
  }
  assert(patchTrios.size > 0, `No trio results for patch ${patch}`);

  for (const [key, { members, games, wins, rankSum, rankCounts, dayKills, rpByCandidate }] of patchTrios) {
    assert(rpByCandidate.size === 3, `Missing candidate RP: ${key}`);
    const candidateRps = members.map((member) => rpByCandidate.get(member));
    const normalRps = candidateRps.filter(isNormalRp);
    const normalAvgRp = normalRps.length > 0
      ? normalRps.reduce((sum, rp) => sum + rp.avgNetRp, 0) / normalRps.length
      : null;
    correctedCandidates += members.length - normalRps.length;
    const teamRpPerGame = candidateRps.reduce((sum, rp) => {
      if (isNormalRp(rp)) return sum + rp.avgNetRp;
      const correctedRp = normalAvgRp ??
        Math.min(maxNetRp, Math.max(minNetRp, rp.avgInGameRp - estimatedEntryCost));
      return sum + correctedRp;
    }, 0);
    // The tuple stores cumulative RP across all three members and games.
    const totalRP = Number((teamRpPerGame * games).toFixed(1));
    const teamAvgRp = totalRP / games / members.length;
    assert(teamAvgRp >= minNetRp && teamAvgRp <= maxNetRp, `Outlier team RP: ${key}`);
    patchGames += games;

    const detail = detailMap.get(key);
    if (detail) {
      detail.detailGames += games;
      detail.detailWins += wins;
      detail.detailTotalRP = Number((detail.detailTotalRP + totalRP).toFixed(1));
      detail.detailRankSum += rankSum;
      rankCounts.forEach((count, index) => {
        detail.rankCounts[index] += count;
      });
      dayKills.forEach((kills, index) => {
        detail.dayKillTotals[index] += kills * games;
      });
    } else {
      detailMap.set(key, {
        members,
        detailGames: games,
        detailWins: wins,
        detailTotalRP: totalRP,
        detailRankSum: rankSum,
        rankCounts,
        dayKillTotals: dayKills.map((kills) => kills * games),
      });
    }
  }
}

const powerCohort = [];
for (const [key, { members, detailGames, detailWins, detailTotalRP, detailRankSum, rankCounts, dayKillTotals }] of detailMap) {
  const dayKills = dayKillTotals.map((kills) => Number((kills / detailGames).toFixed(2)));
  if (detailGames >= minPowerGames) powerCohort.push(dayKills);

  const legacy = mergedMap.get(key);
  mergedMap.set(key, {
    members,
    games: (legacy?.games ?? 0) + detailGames,
    wins: (legacy?.wins ?? 0) + detailWins,
    totalRP: legacy ? Number((legacy.totalRP + detailTotalRP).toFixed(1)) : detailTotalRP,
    rankSum: (legacy?.rankSum ?? 0) + detailRankSum,
    rankCounts,
    dayKills,
  });
}

assert(powerCohort.length > 0, "The sources returned no trios for the power cohort");
const powerSnapshot = {
  minGames: minPowerGames,
  cohortSize: powerCohort.length,
  dayKillsDesc: [0, 1, 2, 3].map((day) =>
    powerCohort.map((dayKills) => dayKills[day]).sort((left, right) => right - left)
  ),
};

let totalGames = 0;
for (const key of [...mergedMap.keys()].sort()) {
  const { members, games, wins, totalRP, rankSum, rankCounts, dayKills } = mergedMap.get(key);
  totalGames += games;
  const tuple = [
    ...members.flatMap(({ character, weapon }) => [character, weapon]),
    games,
    wins,
    totalRP,
    rankSum,
  ];
  if (rankCounts && dayKills) tuple.push(rankCounts, dayKills);
  for (const { anchor } of members) buckets.get(anchor).push(tuple);
}

const digest = createHash("sha256");
const files = new Map();
for (const anchor of [...buckets.keys()].sort((left, right) => left.localeCompare(right))) {
  const items = buckets.get(anchor);
  const json = JSON.stringify({ version: 1, itemCount: items.length, items }) + "\n";
  digest.update(anchor).update("\0").update(json);
  files.set(`${anchor}.json`, json);
}
const version = digest.digest("hex").slice(0, 16);
const manifest = { version, bucketCount: files.size, trioCount: mergedMap.size };

// Publish complete buckets first, then switch the manifest with an atomic rename.
await mkdir(bucketRoot, { recursive: true });
const staging = await mkdtemp(join(bucketRoot, ".build-"));
const stagedBuckets = join(staging, "buckets");
const destination = join(bucketRoot, version);
const stagedManifest = `${manifestPath}.${randomUUID()}.tmp`;
const stagedPowerCohort = `${powerCohortPath}.${randomUUID()}.tmp`;
try {
  await mkdir(stagedBuckets);
  for (const [name, json] of files) await writeFile(join(stagedBuckets, name), json);
  try {
    await rename(stagedBuckets, destination);
  } catch (error) {
    if (error.code !== "EEXIST" && error.code !== "ENOTEMPTY") throw error;
    for (const [name, json] of files) {
      const existing = await readFile(join(destination, name), "utf8");
      assert(existing === json, `Version collision or changed bucket: ${version}/${name}`);
    }
  }
  await writeFile(stagedManifest, JSON.stringify(manifest, null, 2) + "\n");
  await writeFile(stagedPowerCohort, JSON.stringify(powerSnapshot) + "\n");
  await rename(stagedPowerCohort, powerCohortPath);
  await rename(stagedManifest, manifestPath);
} finally {
  await rm(staging, { recursive: true, force: true });
  await rm(stagedManifest, { force: true });
  await rm(stagedPowerCohort, { force: true });
}

process.stdout.write(`${JSON.stringify({
  ...manifest,
  totalGames,
  legacyTrioCount,
  patchTrioCount: detailMap.size,
  overlappingTrioCount: legacyTrioCount + detailMap.size - mergedMap.size,
  patchGames,
  powerCohortSize: powerCohort.length,
  correctedCandidates,
})}\n`);
