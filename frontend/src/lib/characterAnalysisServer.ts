import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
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
export function getCharacterLabData(characterNum: number) {
  if (!aggregates) {
    const load = (name: string): unknown => {
      try {
        return JSON.parse(
          readFileSync(
            path.join(process.cwd(), "public", "data", CHARACTER_LAB_PATCH, `${name}.json`),
            "utf8"
          )
        );
      } catch {
        return {};
      }
    };
    const lab = load("character-lab");
    aggregates = {
      lab,
      resilience: load("team-resilience"),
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
