import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mergeSeasonStatsPatch } from "../../../../scripts/merge-season-stats-patch.mjs";

const BASE = "795a37f70283c759";
const manifest = {
  version: BASE,
  patches: [{ version: "12.7", startDate: "2026-10-29T06:00:00", isActive: true }],
  statsPatches: ["12.7"],
  coreShardCount: 512,
  coreTrios: 3,
};

function stat(patchVersion: string, characterNum: number, tier: string, totalGames: number) {
  return {
    patchVersion,
    characterNum,
    tier,
    bestWeapon: 1,
    totalGames,
    totalWins: 1,
    totalTop3: 2,
    totalRP: 110,
    averageRank: 3.5,
  };
}

function bundle(patch: string) {
  return {
    patchVersion: patch,
    stats: [
      stat(patch, 1, "DIAMOND", 12),
      stat(patch, 2, "DIAMOND", 5),
      stat(patch, 2, "MITHRIL", 9),
    ],
    equipment: {
      1: [["DIAMOND", 7000401, 110412, 202407, 201403, 203404, 204405, 12, 1, 42, 110]],
    },
    skills: {
      1: {
        orders: [["DIAMOND", 1, 7000401, [1011000], 12, 1, 110]],
        tactical: [["DIAMOND", 1, 110, 12, 1, 42, 110]],
      },
    },
    traits: { 1: [["DIAMOND", 1, 7000401, 7010901, 7011401, 7110101, null, 12, 1]] },
  };
}

let frontend: string;
const file = (relative: string) => path.join(frontend, relative);
const snapshot = (version: string, relative: string) =>
  `public/data/season-stats/${version}/${relative}`;
const manifestPath = "src/data/season-stats-snapshot.json";
const input = (patch: string) => `public/data/${patch}/character-season-bundle.json`;
const raw = (relative: string) => readFileSync(file(relative));
const json = (relative: string) => JSON.parse(raw(relative).toString());
const uncompressed = (relative: string) => JSON.parse(gunzipSync(raw(relative)).toString());

function write(relative: string, value: unknown) {
  const destination = file(relative);
  mkdirSync(path.dirname(destination), { recursive: true });
  const content = JSON.stringify(value);
  writeFileSync(destination, destination.endsWith(".gz") ? gzipSync(content) : content);
}

beforeEach(() => {
  frontend = mkdtempSync(path.join(tmpdir(), "ermeta-season-"));
  const legacy = stat("12.7", 1, "DIAMOND", 30);
  write(manifestPath, manifest);
  write(snapshot(BASE, "stats/12.7.json"), [legacy]);
  write(snapshot(BASE, "character-stats/1.json"), {
    "12.7": { rows: [legacy], gamesByTier: { DIAMOND: 30 } },
  });
  write(snapshot(BASE, "builds/traits/12.7-1.json.gz"), bundle("12.7").traits[1]);
  write(snapshot(BASE, "cores/0.json.gz"), [["1:1|2:3|4:5", 1, [1, 2, 3]]]);
});

afterEach(() => rmSync(frontend, { recursive: true, force: true }));

describe("mergeSeasonStatsPatch", () => {
  it("publishes matching stats, global denominators and gzip buckets beside the immutable base", () => {
    const source = bundle("13.2");
    write(input("13.2"), source);
    const { version, statsPatches } = mergeSeasonStatsPatch("13.2", frontend);
    expect(version).toMatch(/^[0-9a-f]{16}$/);
    expect(version).not.toBe(BASE);
    expect(statsPatches).toEqual(["13.2", "12.7"]);
    expect(json(manifestPath)).toEqual({ ...manifest, version, statsPatches });
    expect(json(snapshot(version, "stats/13.2.json"))).toEqual(source.stats);
    expect(json(snapshot(version, "character-stats/1.json"))).toEqual({
      ...json(snapshot(BASE, "character-stats/1.json")),
      "13.2": { rows: [source.stats[0]], gamesByTier: { DIAMOND: 17, MITHRIL: 9 } },
    });
    expect(json(snapshot(version, "character-stats/2.json"))["13.2"]).toEqual({
      rows: source.stats.slice(1),
      gamesByTier: { DIAMOND: 17, MITHRIL: 9 },
    });
    for (const kind of ["equipment", "skills", "traits"] as const) {
      expect(uncompressed(snapshot(version, `builds/${kind}/13.2-1.json.gz`))).toEqual(
        source[kind][1]
      );
    }
    for (const asset of ["stats/12.7.json", "builds/traits/12.7-1.json.gz", "cores/0.json.gz"]) {
      expect(raw(snapshot(version, asset))).toEqual(raw(snapshot(BASE, asset)));
    }
    expect(json(snapshot(BASE, "character-stats/1.json"))).not.toHaveProperty(["13.2"]);
    expect(existsSync(file(snapshot(BASE, "stats/13.2.json")))).toBe(false);
    expect(mergeSeasonStatsPatch("13.2", frontend).version).toBe(version);
  });

  it("replaces the patch without stale buckets and retains other merged patches", () => {
    write(input("13.2"), bundle("13.2"));
    const first = mergeSeasonStatsPatch("13.2", frontend);
    write(input("13.1"), bundle("13.1"));
    mergeSeasonStatsPatch("13.1", frontend);
    write(input("13.2"), {
      ...bundle("13.2"),
      stats: [stat("13.2", 2, "METEORITE", 20)],
      equipment: {},
      skills: {},
      traits: {},
    });
    const { version, statsPatches } = mergeSeasonStatsPatch("13.2", frontend);

    expect(statsPatches).toEqual(["13.2", "13.1", "12.7"]);
    expect(json(snapshot(version, "character-stats/1.json"))).not.toHaveProperty(["13.2"]);
    expect(json(snapshot(version, "character-stats/1.json"))).toHaveProperty(["13.1"]);
    expect(existsSync(file(snapshot(version, "builds/skills/13.2-1.json.gz")))).toBe(false);
    expect(existsSync(file(snapshot(first.version, "builds/skills/13.2-1.json.gz")))).toBe(true);
  });

  it("preserves the manifest if rebuilding from the base would lose an earlier patch", () => {
    const published = { ...manifest, version: "abcdef0123456789", statsPatches: ["13.2", "13.1", "12.7"] };
    write(manifestPath, published);
    write(input("13.2"), bundle("13.2"));
    expect(() => mergeSeasonStatsPatch("13.2", frontend)).toThrow("Missing local stats for an earlier patch");
    expect(json(manifestPath)).toEqual(published);
  });

  it("leaves the published manifest and base in place when a bundle is invalid", () => {
    write(input("13.2"), { ...bundle("13.2"), skills: { 1: { orders: [] } } });
    expect(() => mergeSeasonStatsPatch("13.2", frontend)).toThrow("Invalid 13.2 skills bucket");
    expect(json(manifestPath)).toEqual(manifest);
    expect(readdirSync(file("public/data/season-stats"))).toEqual([BASE]);
  });
});
