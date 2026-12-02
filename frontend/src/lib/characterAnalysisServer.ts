import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  CHARACTER_LAB_PATCH,
  createCharacterPowerRankIndex,
  normalizeCharacterLabData,
} from "./characterAnalysisData";

// Read once per build worker. Only the requested character is serialized into RSC.
let aggregates:
  | {
      lab: unknown;
      resilience: unknown;
      powerRanks: ReturnType<typeof createCharacterPowerRankIndex>;
    }
  | undefined;

function readAggregate(filePath: string): unknown {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return {};
  }
}

// Literal filenames keep Next.js tracing from scanning unrelated public/data JSON.
function readCharacterLab(): unknown {
  try {
    const compressed = readFileSync(
      join(process.cwd(), "public/data", CHARACTER_LAB_PATCH, "character-lab.json.gz")
    );
    return JSON.parse(gunzipSync(compressed).toString("utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return readAggregate(
        join(process.cwd(), "public/data", CHARACTER_LAB_PATCH, "character-lab.json")
      );
    }
    return {};
  }
}

export function getCharacterLabData(characterNum: number) {
  if (!aggregates) {
    const lab = readCharacterLab();
    aggregates = {
      lab,
      resilience: readAggregate(
        join(process.cwd(), "public/data", CHARACTER_LAB_PATCH, "team-resilience.json")
      ),
      powerRanks: createCharacterPowerRankIndex(lab),
    };
  }
  return normalizeCharacterLabData(
    characterNum,
    aggregates.lab,
    aggregates.resilience,
    CHARACTER_LAB_PATCH,
    aggregates.powerRanks
  );
}
