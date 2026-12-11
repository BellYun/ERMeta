#!/usr/bin/env node
import { createHash } from "node:crypto";
import {
  constants,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { BASE_VERSION, bundledSeasonSnapshot } from "./lib/bundled-season-snapshot.mjs";

const FRONTEND = fileURLToPath(new URL("../", import.meta.url));
const KINDS = ["equipment", "skills", "traits"];
const BASE_TIERS = new Set(["DIAMOND", "METEORITE", "MITHRIL"]);
const PATCH = /^\d+\.\d+$/;
const CHARACTER = /^[1-9]\d*$/;

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isCode = (value) => Number.isSafeInteger(value) && value > 0;
const isNullableCode = (value) => value === null || isCode(value);
const isTier = (value) => BASE_TIERS.has(value);
const isStatTier = (value) => isTier(value) || value === "ALL";
const counts = (games, wins) => isCode(games) && Number.isSafeInteger(wins) && wins >= 0 && wins <= games;

export function validateBundle(bundle, patch, { nonnegative = false } = {}) {
  const numbers = (...values) => values.every((n) => Number.isFinite(n) && (!nonnegative || n >= 0));
  if (bundle?.patchVersion !== patch || !Array.isArray(bundle.stats) ||
      !bundle.stats.some((row) => isTier(row?.tier))) {
    throw new Error(`Expected a ${patch} character season bundle with ranked stats`);
  }
  const characters = new Set();
  const keys = new Set();
  for (const row of bundle.stats) {
    if (!row || row.patchVersion !== patch || !isStatTier(row.tier) ||
        !isCode(row.characterNum) || !isNullableCode(row.bestWeapon) ||
        !counts(row.totalGames, row.totalWins) || !Number.isSafeInteger(row.totalTop3) ||
        row.totalTop3 < row.totalWins || row.totalTop3 > row.totalGames ||
        !numbers(row.totalRP, row.averageRank) || row.averageRank < 1) {
      throw new Error(`Invalid ${patch} stat row`);
    }
    const key = `${row.characterNum}:${row.tier}:${row.bestWeapon}`;
    if (keys.has(key)) throw new Error(`Duplicate ${patch} stat row ${key}`);
    keys.add(key);
    if (isTier(row.tier)) characters.add(String(row.characterNum));
  }

  const allRows = (rows, length, valid) =>
    Array.isArray(rows) && rows.every((row) => Array.isArray(row) && row.length === length && valid(row));
  const validators = {
    equipment: (rows) => allRows(rows, 11, ([tier, core, weapon, chest, head, arm, leg, games, wins, rank, rp]) =>
      isTier(tier) && [core, weapon, chest, head, arm, leg].every(isNullableCode) &&
      counts(games, wins) && numbers(rank, rp)),
    traits: (rows) => allRows(rows, 9, ([tier, weapon, core, sub1, sub2, option1, option2, games, wins]) =>
      isTier(tier) && [weapon, core, sub1, sub2, option1, option2].every(isNullableCode) && counts(games, wins)),
    skills: (bucket) => isObject(bucket) &&
      allRows(bucket.orders, 7, ([tier, weapon, core, order, games, wins, rp]) =>
        isTier(tier) && isNullableCode(weapon) && isNullableCode(core) &&
        Array.isArray(order) && order.length > 0 && order.every(isCode) && counts(games, wins) && numbers(rp)) &&
      allRows(bucket.tactical, 7, ([tier, weapon, skill, games, wins, rank, rp]) =>
        isTier(tier) && isNullableCode(weapon) && isCode(skill) && counts(games, wins) && numbers(rank, rp)),
  };
  for (const kind of KINDS) {
    if (!isObject(bundle[kind])) throw new Error(`Expected ${kind} buckets keyed by character code`);
    for (const [character, value] of Object.entries(bundle[kind])) {
      if (!characters.has(character) || !validators[kind](value)) {
        throw new Error(`Invalid ${patch} ${kind} bucket for character ${character}`);
      }
    }
  }
}

export function writePatch(output, patch, bundle) {
  mkdirSync(path.join(output, "stats"), { recursive: true });
  writeFileSync(path.join(output, "stats", `${patch}.json`), JSON.stringify(bundle.stats));

  const gamesByTier = {};
  const rowsByCharacter = new Map();
  for (const row of bundle.stats) {
    gamesByTier[row.tier] = (gamesByTier[row.tier] ?? 0) + row.totalGames;
    const character = String(row.characterNum);
    if (!rowsByCharacter.has(character)) rowsByCharacter.set(character, []);
    rowsByCharacter.get(character).push(row);
  }

  const characters = path.join(output, "character-stats");
  mkdirSync(characters, { recursive: true });
  const previousCharacters = readdirSync(characters)
    .filter((name) => name.endsWith(".json") && CHARACTER.test(name.slice(0, -5)))
    .map((name) => name.slice(0, -5));
  for (const character of new Set([...previousCharacters, ...rowsByCharacter.keys()])) {
    const file = path.join(characters, `${character}.json`);
    const history = existsSync(file) ? readJson(file) : {};
    const rows = rowsByCharacter.get(character);
    if (rows) {
      history[patch] = { rows, gamesByTier };
    } else if (Object.hasOwn(history, patch)) {
      delete history[patch];
    } else {
      continue;
    }
    if (Object.keys(history).length) writeFileSync(file, JSON.stringify(history));
    else rmSync(file);
  }

  for (const kind of KINDS) {
    const dir = path.join(output, "builds", kind);
    mkdirSync(dir, { recursive: true });
    for (const name of readdirSync(dir)) {
      if (name.startsWith(`${patch}-`) && name.endsWith(".json.gz")) rmSync(path.join(dir, name));
    }
    for (const [character, bucket] of Object.entries(bundle[kind])) {
      writeFileSync(path.join(dir, `${patch}-${character}.json.gz`), gzipSync(JSON.stringify(bucket), { level: 6 }));
    }
  }
}

export function* snapshotFiles(directory, prefix = "") {
  const entries = readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : Number(a.name > b.name)));
  for (const entry of entries) {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) yield* snapshotFiles(path.join(directory, entry.name), relative + "/");
    else yield relative;
  }
}

export function snapshotVersion(output) {
  const digest = createHash("sha256");
  for (const file of snapshotFiles(output)) {
    digest.update(file + "\0").update(readFileSync(path.join(output, file)));
  }
  return digest.digest("hex").slice(0, 16);
}

export function patchManifest(manifest, patch, version) {
  const statsPatches = [...new Set([patch, ...manifest.statsPatches])].sort((a, b) => {
    const [aMajor, aMinor] = a.split(".").map(Number);
    const [bMajor, bMinor] = b.split(".").map(Number);
    return bMajor - aMajor || bMinor - aMinor;
  });
  return { ...manifest, version, statsPatches };
}

export function mergeSeasonStatsPatch(patch, frontend = FRONTEND) {
  if (!PATCH.test(patch)) throw new Error("Usage: node scripts/merge-season-stats-patch.mjs 13.2");

  const data = path.join(frontend, "public/data");
  const snapshots = path.join(data, "season-stats");
  const manifestFile = path.join(frontend, "src/data/season-stats-snapshot.json");
  const bundle = readJson(path.join(data, patch, "character-season-bundle.json"));
  validateBundle(bundle, patch);

  // Serialize publishers so concurrent merges cannot drop a previously published patch.
  const lock = path.join(path.dirname(manifestFile), ".season-stats-merge.lock");
  mkdirSync(lock);
  let staged;
  try {
    const manifest = readJson(manifestFile);
    if (!/^[0-9a-f]{16}$/.test(manifest.version) || !Array.isArray(manifest.statsPatches) ||
        !existsSync(path.join(snapshots, BASE_VERSION))) {
      throw new Error("Expected the immutable base snapshot and an active season stats manifest");
    }

    const bundled = bundledSeasonSnapshot(snapshots, manifest, patch);
    staged = mkdtempSync(path.join(snapshots, ".merge-"));
    const output = path.join(staged, "snapshot");
    cpSync(path.join(snapshots, bundled.version), output, { recursive: true, mode: constants.COPYFILE_FICLONE });
    writePatch(output, patch, bundle);
    const version = snapshotVersion(output);
    const nextManifest = patchManifest(manifest, patch, version);
    const destination = path.join(snapshots, version);
    if (!existsSync(destination)) renameSync(output, destination);

    const tempManifest = path.join(lock, "season-stats-snapshot.json");
    writeFileSync(tempManifest, JSON.stringify(nextManifest, null, 2) + "\n");
    renameSync(tempManifest, manifestFile);
    return nextManifest;
  } finally {
    if (staged) rmSync(staged, { recursive: true, force: true });
    rmSync(lock, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const { version } = mergeSeasonStatsPatch(process.argv[2]);
    process.stdout.write(`Published ${process.argv[2]} in season-stats/${version}\n`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
