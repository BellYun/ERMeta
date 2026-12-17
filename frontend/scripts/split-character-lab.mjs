import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { loadSource } from "./lib/patch-forecast-source.mjs";

const patch = process.argv[2];
if (!/^\d+\.\d+$/.test(patch ?? "")) {
  throw new Error("Usage: node scripts/split-character-lab.mjs <patch> (e.g. 13.2)");
}

const directory = join("public/data", patch);
const aggregate = join(directory, "character-lab.json");
let source;
try {
  source = gunzipSync(readFileSync(aggregate + ".gz")).toString("utf8");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  source = readFileSync(aggregate, "utf8");
}
const lab = JSON.parse(source);
const { createCharacterPowerRankIndex } = loadSource(
  "features/character/lib/characterAnalysisData.ts"
);
const powerRanks = Object.fromEntries(createCharacterPowerRankIndex(lab));

const shards = new Map();
for (const [key, build] of Object.entries(lab)) {
  const character = Number(key.split("_", 1)[0]);
  if (!Number.isSafeInteger(character) || character <= 0)
    throw new Error(`Invalid build key: ${key}`);
  if (!shards.has(character)) shards.set(character, {});
  shards.get(character)[key] = build;
}

const shardDirectory = join(directory, "character-lab");
mkdirSync(shardDirectory, { recursive: true });
for (const [character, builds] of shards) {
  writeFileSync(
    join(shardDirectory, `${character}.json.gz`),
    gzipSync(JSON.stringify(builds), { level: 9 })
  );
}
writeFileSync(join(directory, "character-lab-power-ranks.json"), JSON.stringify(powerRanks) + "\n");

// A regenerated patch may no longer have any builds for a character.
for (const file of readdirSync(shardDirectory)) {
  const match = /^(\d+)\.json\.gz$/.exec(file);
  if (match && !shards.has(Number(match[1]))) unlinkSync(join(shardDirectory, file));
}
process.stdout.write(
  `Wrote ${shards.size} character shards and ${Object.keys(powerRanks).length} power rank entries for ${patch}.\n`
);
