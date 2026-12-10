import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:fs", () => ({ readFileSync: vi.fn() }));

const labPath = join(process.cwd(), "public/data/13.2/character-lab.json");
const lab = JSON.stringify({ "10_1_7100201": { sampleGames: 33 } });

describe("getCharacterLabData", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.mocked(readFileSync).mockReset();
  });

  it("loads the gzip aggregate without reading the plain JSON", async () => {
    vi.mocked(readFileSync).mockReturnValueOnce(gzipSync(lab)).mockReturnValueOnce("{}");

    const { getCharacterLabData } =
      await import("@/features/character/lib/characterAnalysisServer");

    expect(getCharacterLabData(10).builds[0]?.sampleGames).toBe(33);
    expect(readFileSync).toHaveBeenNthCalledWith(1, `${labPath}.gz`);
    expect(readFileSync).toHaveBeenNthCalledWith(
      2,
      join(process.cwd(), "public/data/13.2/team-resilience.json"),
      "utf8"
    );
    expect(readFileSync).toHaveBeenCalledTimes(2);
  });

  it("loads plain JSON when the gzip aggregate is missing", async () => {
    vi.mocked(readFileSync)
      .mockImplementationOnce(() => {
        throw Object.assign(new Error("Missing gzip aggregate"), { code: "ENOENT" });
      })
      .mockReturnValueOnce(lab)
      .mockReturnValueOnce("{}");

    const { getCharacterLabData } =
      await import("@/features/character/lib/characterAnalysisServer");

    expect(getCharacterLabData(10).builds[0]?.sampleGames).toBe(33);
    expect(readFileSync).toHaveBeenNthCalledWith(1, `${labPath}.gz`);
    expect(readFileSync).toHaveBeenNthCalledWith(2, labPath, "utf8");
  });
});
