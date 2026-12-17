import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  CHARACTER_LAB_PATCH,
  createCharacterPowerRankIndex,
  normalizeCharacterLabData,
  selectCharacterLabBuild,
  type CharacterLabData,
  type CharacterPowerRank,
} from "./characterAnalysisData";
import { getRepresentativeWeaponCode } from "./weaponMap";

const MAX_CACHED_CHARACTERS = 16;
const characters = new Map<number, CharacterLabData>();
type PowerRanks = Map<string, CharacterPowerRank[]>;
let shardPowerRanks: PowerRanks | undefined;
let resilience: unknown;
let fallback: { lab: unknown; powerRanks: PowerRanks } | undefined;

function readAggregate(filePath: string): unknown {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return {};
  }
}

function readGzip(filePath: string): unknown {
  return JSON.parse(gunzipSync(readFileSync(filePath)).toString("utf8"));
}

// Literal filenames keep Next.js tracing from scanning unrelated public/data JSON.
function readCharacterLab(): unknown {
  try {
    return readGzip(
      join(process.cwd(), "public/data", CHARACTER_LAB_PATCH, "character-lab.json.gz")
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return readAggregate(
        join(process.cwd(), "public/data", CHARACTER_LAB_PATCH, "character-lab.json")
      );
    }
    return {};
  }
}

function readCharacterSource(characterNum: number) {
  try {
    if (!shardPowerRanks) {
      const ranks: Record<string, CharacterPowerRank[]> = JSON.parse(
        readFileSync(
          join(process.cwd(), "public/data", CHARACTER_LAB_PATCH, "character-lab-power-ranks.json"),
          "utf8"
        )
      );
      shardPowerRanks = new Map(Object.entries(ranks));
    }
    const lab = readGzip(
      join(
        process.cwd(),
        "public/data",
        CHARACTER_LAB_PATCH,
        "character-lab",
        `${characterNum}.json.gz`
      )
    );
    return { lab, powerRanks: shardPowerRanks };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  if (!fallback) {
    const lab = readCharacterLab();
    fallback = { lab, powerRanks: createCharacterPowerRankIndex(lab) };
  }
  return fallback;
}

export function getCharacterLabData(characterNum: number) {
  const cached = characters.get(characterNum);
  if (cached) {
    characters.delete(characterNum);
    characters.set(characterNum, cached);
    return cached;
  }

  const { lab, powerRanks } = readCharacterSource(characterNum);
  if (resilience === undefined) {
    resilience = readAggregate(
      join(process.cwd(), "public/data", CHARACTER_LAB_PATCH, "team-resilience.json")
    );
  }
  const character = normalizeCharacterLabData(
    characterNum,
    lab,
    resilience,
    CHARACTER_LAB_PATCH,
    powerRanks
  );
  characters.set(characterNum, character);
  if (characters.size > MAX_CACHED_CHARACTERS) {
    characters.delete(characters.keys().next().value!);
  }
  return character;
}

export function getInitialCharacterLabData(code: number): CharacterLabData {
  const lab = getCharacterLabData(code);
  const initial = selectCharacterLabBuild(lab.builds, getRepresentativeWeaponCode(code), null);
  return {
    ...lab,
    builds: lab.builds.map((build) =>
      build !== initial && build.compositions?.length
        ? { ...build, compositions: [], compositionsDeferred: true }
        : build
    ),
  };
}
