import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { createCharacterPowerRankIndex } from "@/features/character/lib/characterAnalysisData";

it.each(["json.gz", "json"])(
  "splits the .%s source and preserves the snapshot-wide rank index",
  (extension) => {
    const lab = {
      "10_1_1": { sampleGames: 100, powerCurve: { D1D: 1 } },
      "10_1_2": { sampleGames: 5, powerCurve: { D1D: 3 } },
      "20_2_1": { sampleGames: 20, powerCurve: { D1D: 2 } },
    };
    const cwd = mkdtempSync(join(tmpdir(), "split-character-lab-"));
    try {
      const directory = join(cwd, "public/data/13.2");
      const shards = join(directory, "character-lab");
      mkdirSync(shards, { recursive: true });
      writeFileSync(join(shards, "30.json.gz"), gzipSync("{}"));
      const json = JSON.stringify(lab);
      // For the gzip case, a different plain source verifies gzip takes precedence.
      writeFileSync(join(directory, "character-lab.json"), extension === "json" ? json : "{}");
      if (extension === "json.gz")
        writeFileSync(join(directory, "character-lab.json.gz"), gzipSync(json));
      execFileSync(
        process.execPath,
        [join(process.cwd(), "scripts/split-character-lab.mjs"), "13.2"],
        { cwd }
      );

      expect(readdirSync(shards).sort()).toEqual(["10.json.gz", "20.json.gz"]);
      const readShard = (code: number) =>
        JSON.parse(gunzipSync(readFileSync(join(shards, `${code}.json.gz`))).toString());
      expect(readShard(10)).toEqual({ "10_1_1": lab["10_1_1"], "10_1_2": lab["10_1_2"] });
      expect(readShard(20)).toEqual({ "20_2_1": lab["20_2_1"] });
      const ranks = JSON.parse(
        readFileSync(join(directory, "character-lab-power-ranks.json"), "utf8")
      );
      expect(ranks).toEqual(Object.fromEntries(createCharacterPowerRankIndex(lab)));
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
);
