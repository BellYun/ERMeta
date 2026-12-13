import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:fs", () => ({ readFileSync: vi.fn() }));

const directory = join(process.cwd(), "public/data/13.3");
const labPath = join(directory, "character-lab.json");
const rankPath = join(directory, "character-lab-power-ranks.json");
const teamPath = join(directory, "team-resilience.json");
const shardPath = (code: number) => join(directory, "character-lab", `${code}.json.gz`);
const key = "10_1_7100201";
const lab = JSON.stringify({ [key]: { sampleGames: 33, powerCurve: { D1D: 2 } } });
const ranks = [{ phase: "D1D", rank: 4, total: 9 }];
const team = JSON.stringify({ [key]: { resilienceGrade: "S" } });

function mockFiles(files: Record<string, string | Buffer>) {
  vi.mocked(readFileSync).mockImplementation((path) => {
    const file = files[String(path)];
    if (file === undefined) throw Object.assign(new Error(String(path)), { code: "ENOENT" });
    return file;
  });
}

describe("getCharacterLabData", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.mocked(readFileSync).mockReset();
  });

  it("uses the character shard, global ranks and team data without opening the aggregate", async () => {
    mockFiles({
      [shardPath(10)]: gzipSync(lab),
      [rankPath]: JSON.stringify({ [key]: ranks }),
      [teamPath]: team,
    });

    const { getCharacterLabData } =
      await import("@/features/character/lib/characterAnalysisServer");
    expect(getCharacterLabData(10).builds).toMatchObject([
      { buildKey: key, sampleGames: 33, power: { ranks }, resilience: { grade: "S" } },
    ]);
    expect(readFileSync).toHaveBeenCalledWith(shardPath(10));
    expect(readFileSync).toHaveBeenCalledWith(rankPath, "utf8");
    expect(readFileSync).toHaveBeenCalledWith(teamPath, "utf8");
    expect(readFileSync).toHaveBeenCalledTimes(3);
  });

  it("loads the gzip aggregate when the shard is missing and still uses other available shards", async () => {
    mockFiles({
      [rankPath]: "{}",
      [shardPath(11)]: gzipSync(JSON.stringify({ "11_1_1": { sampleGames: 20 } })),
      [`${labPath}.gz`]: gzipSync(lab),
      [teamPath]: team,
    });

    const { getCharacterLabData } =
      await import("@/features/character/lib/characterAnalysisServer");
    expect(getCharacterLabData(10).builds[0]?.power.ranks?.[0]).toEqual({
      phase: "D1D",
      rank: 1,
      total: 1,
    });
    expect(getCharacterLabData(11).builds[0]?.sampleGames).toBe(20);
    expect(readFileSync).toHaveBeenCalledWith(`${labPath}.gz`);
    expect(readFileSync).not.toHaveBeenCalledWith(labPath, "utf8");
  });

  it("loads plain JSON when the rank file and gzip aggregate are missing", async () => {
    mockFiles({ [shardPath(10)]: gzipSync("{}"), [labPath]: lab, [teamPath]: team });

    const { getCharacterLabData } =
      await import("@/features/character/lib/characterAnalysisServer");
    expect(getCharacterLabData(10).builds[0]?.sampleGames).toBe(33);
    expect(readFileSync).toHaveBeenCalledWith(`${labPath}.gz`);
    expect(readFileSync).toHaveBeenCalledWith(labPath, "utf8");
  });

  it.each([
    { [rankPath]: "invalid JSON", [shardPath(10)]: gzipSync(lab) },
    { [rankPath]: "{}", [shardPath(10)]: Buffer.from("invalid gzip") },
  ])("surfaces malformed split files without opening the aggregate", async (files) => {
    mockFiles(files);

    const { getCharacterLabData } =
      await import("@/features/character/lib/characterAnalysisServer");
    expect(() => getCharacterLabData(10)).toThrow();
    expect(readFileSync).not.toHaveBeenCalledWith(`${labPath}.gz`);
    expect(readFileSync).not.toHaveBeenCalledWith(labPath, "utf8");
  });

  it("returns an empty initial result when neither shards nor aggregates ship", async () => {
    mockFiles({});
    const { getInitialCharacterLabData } =
      await import("@/features/character/lib/characterAnalysisServer");
    expect(getInitialCharacterLabData(10)).toEqual({ patch: "13.3", builds: [] });
  });

  it("retains shared files and the 16 most recently used character results", async () => {
    const files: Record<string, string | Buffer> = { [rankPath]: "{}", [teamPath]: "{}" };
    for (let code = 1; code <= 17; code++) files[shardPath(code)] = gzipSync("{}");
    mockFiles(files);

    const { getCharacterLabData } =
      await import("@/features/character/lib/characterAnalysisServer");
    for (let code = 1; code <= 16; code++) getCharacterLabData(code);
    getCharacterLabData(1);
    getCharacterLabData(17);
    getCharacterLabData(1);
    getCharacterLabData(2);

    const reads = vi.mocked(readFileSync).mock.calls.map(([path]) => path);
    expect(reads.filter((path) => path === shardPath(1))).toHaveLength(1);
    expect(reads.filter((path) => path === shardPath(2))).toHaveLength(2);
    expect(reads.filter((path) => path === rankPath)).toHaveLength(1);
    expect(reads.filter((path) => path === teamPath)).toHaveLength(1);
  });
});
