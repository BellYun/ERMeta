import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const patches = ["12.1", "12.2", "12.3", "12.4", "12.5", "12.6", "12.7", "13.2", "13.3"];
const destination = new URL("../src/data/character-best-traits-12-1.json", import.meta.url);
const samplesByWeapon = new Map();

for (const patch of patches) {
  const source = new URL(`../public/data/${patch}/character-lab.json`, import.meta.url);
  let json;
  try {
    json = await readFile(source, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") continue;
    throw error;
  }
  const builds = JSON.parse(json);
  for (const [buildKey, { characterNum, bestWeapon, traitCore, sampleGames }] of Object.entries(
    builds
  )) {
    assert(
      [characterNum, bestWeapon, traitCore, sampleGames].every(
        (value) => Number.isSafeInteger(value) && value > 0
      ),
      `Invalid character-lab build: ${patch}/${buildKey}`
    );

    const key = `${characterNum}_${bestWeapon}`;
    let traits = samplesByWeapon.get(key);
    if (!traits) {
      traits = new Map();
      samplesByWeapon.set(key, traits);
    }
    traits.set(traitCore, (traits.get(traitCore) ?? 0) + sampleGames);
  }
}

const bestTraits = new Map();

for (const [key, traits] of samplesByWeapon) {
  let bestTrait;
  let bestGames = 0;
  for (const [traitCore, sampleGames] of traits) {
    if (sampleGames > bestGames || (sampleGames === bestGames && traitCore < bestTrait)) {
      bestTrait = traitCore;
      bestGames = sampleGames;
    }
  }
  bestTraits.set(key, bestTrait);
}

assert(bestTraits.size > 0, "The source returned no character traits");
const mapping = Object.fromEntries(
  [...bestTraits].sort(([left], [right]) => left.localeCompare(right))
);
await writeFile(destination, JSON.stringify(mapping, null, 2) + "\n");
