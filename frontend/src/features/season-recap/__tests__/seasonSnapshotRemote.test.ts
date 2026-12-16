import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import manifest from "@/data/season-stats-snapshot.json";
import { bundledSeasonSnapshot } from "../../../../scripts/lib/bundled-season-snapshot.mjs";

function useBundledPatch() {
  const { version, statsPatches } = bundledSeasonSnapshot("./public/data/season-stats", manifest);
  vi.stubEnv("NEXT_PUBLIC_BUNDLED_SEASON_SNAPSHOT", JSON.stringify({ version, statsPatches }));
  return "12.6";
}

const base = "https://project.example/storage/v1/object/public/custom-bucket";
const version = "abcdef0123456789";
const remote = "/api/season-snapshot/";
const local = "/data/season-stats/" + manifest.version + "/";
const patch = manifest.statsPatches[0];
const file = "stats/" + patch + ".json";
const mockFetch = vi.fn<typeof fetch>();
const json = (value: unknown) => Response.json(value);
const pointer = (hash = version, patches = [patch]) =>
  json({ version: hash, statsPatches: patches });
const paths = () => mockFetch.mock.calls.map(([url]) => url);

beforeEach(() => {
  vi.resetModules();
  mockFetch.mockReset();
  vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", base + "///");
  vi.stubGlobal("window", {});
  vi.stubGlobal("fetch", mockFetch);
});
afterEach(() => {
  vi.doUnmock("@/features/season-recap/lib/server/seasonSnapshot");
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("season snapshot pointer", () => {
  it("keeps the bundled exports, local deduplication and unknown-patch behavior without a URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const { seasonSnapshot, seasonSnapshotPath, fetchSnapshotStatRows, fetchSeasonSnapshot } =
      await import("@/features/season-recap/lib/seasonSnapshot");
    expect(seasonSnapshot).toEqual(manifest);
    expect(seasonSnapshotPath(file)).toBe(local + file);
    mockFetch
      .mockResolvedValueOnce(json([1]))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await Promise.all([fetchSnapshotStatRows(patch), fetchSnapshotStatRows(patch)])).toEqual(
      [[1], [1]]
    );
    expect(await fetchSnapshotStatRows("unknown")).toEqual([]);
    expect(await fetchSeasonSnapshot("absent.json")).toBeNull();
    expect(paths()).toEqual([local + file, local + "absent.json"]);
  });

  it("uses the shipped archive for local rows and omits patches absent from it", async () => {
    vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", "off");
    const bundled = { version: "0123456789abcdef", statsPatches: ["12.7"] };
    vi.stubEnv("NEXT_PUBLIC_BUNDLED_SEASON_SNAPSHOT", JSON.stringify(bundled));
    const { seasonSnapshot, fetchSnapshotStatRows } = await import("@/features/season-recap/lib/seasonSnapshot");
    expect(seasonSnapshot).toMatchObject(bundled);
    mockFetch.mockResolvedValueOnce(json([1]));
    expect(await fetchSnapshotStatRows("12.7")).toEqual([1]);
    expect(await fetchSnapshotStatRows("13.2")).toEqual([]);
    expect(paths()).toEqual([`/data/season-stats/${bundled.version}/stats/12.7.json`]);
  });

  it("reads a remote-only patch for server rendering when the bundled archive is older", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubEnv("NEXT_PUBLIC_BUNDLED_SEASON_SNAPSHOT", JSON.stringify({
      version: "0123456789abcdef", statsPatches: ["12.7"],
    }));
    mockFetch.mockResolvedValueOnce(pointer()).mockResolvedValueOnce(json([1]));
    const { readSnapshotStatRows } = await import("@/features/season-recap/lib/server/seasonSnapshot");
    expect(await readSnapshotStatRows(patch)).toEqual([1]);
    expect(paths()).toEqual([base + "/manifest.json", base + "/" + version + "/" + file]);
  });

  it("derives the remote Storage URL from NEXT_PUBLIC_SUPABASE_URL when explicit URL is omitted", async () => {
    vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.example");
    vi.stubGlobal("window", undefined);
    const { hasRemoteSeasonSnapshot, fetchSeasonSnapshot } = await import("@/features/season-recap/lib/seasonSnapshot");
    expect(hasRemoteSeasonSnapshot).toBe(true);
    mockFetch.mockResolvedValueOnce(pointer()).mockResolvedValueOnce(json(["derived"]));
    expect(await fetchSeasonSnapshot(file)).toEqual(["derived"]);
    expect(paths()).toEqual([
      "https://project.example/storage/v1/object/public/season-stats/manifest.json",
      "https://project.example/storage/v1/object/public/season-stats/" + version + "/" + file,
    ]);
  });

  it("disables remote snapshots when NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL is set to off", async () => {
    vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", "off");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.example");
    const {
      hasRemoteSeasonSnapshot,
      fetchRemoteSnapshotPointer,
      seedRemoteSnapshotPointer,
      fetchSeasonSnapshot,
    } = await import("@/features/season-recap/lib/seasonSnapshot");
    seedRemoteSnapshotPointer({ version, statsPatches: [patch] });
    expect(hasRemoteSeasonSnapshot).toBe(false);
    expect(await fetchRemoteSnapshotPointer()).toBeNull();
    mockFetch.mockResolvedValueOnce(json(["local-only"]));
    expect(await fetchSeasonSnapshot(file)).toEqual(["local-only"]);
    expect(paths()).toEqual([local + file]);
  });

  it("uses absolute Storage URLs when rendering on the server", async () => {
    vi.stubGlobal("window", undefined);
    const { fetchSeasonSnapshot } = await import("@/features/season-recap/lib/seasonSnapshot");
    mockFetch.mockResolvedValueOnce(pointer()).mockResolvedValueOnce(json(["remote"]));
    expect(await fetchSeasonSnapshot(file)).toEqual(["remote"]);
    expect(paths()).toEqual([base + "/manifest.json", base + "/" + version + "/" + file]);
  });

  it("uses a server seed immediately and refreshes the manifest on the first lookup at expiry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const {
      fetchSeasonSnapshot,
      fetchSnapshotStatRows,
      seasonSnapshotCacheTtlMs,
      seedRemoteSnapshotPointer,
    } = await import("@/features/season-recap/lib/seasonSnapshot");
    const start = Date.now();
    const next = "0123456789abcdef";
    seedRemoteSnapshotPointer({ version, statsPatches: [patch] });
    mockFetch
      .mockResolvedValueOnce(json([1]))
      .mockResolvedValueOnce(json(["profile"]))
      .mockResolvedValueOnce(pointer(next))
      .mockResolvedValueOnce(json([2]));

    expect(await fetchSnapshotStatRows(patch)).toEqual([1]);
    vi.setSystemTime(start + seasonSnapshotCacheTtlMs - 1);
    expect(await fetchSeasonSnapshot("character-stats/1.json")).toEqual(["profile"]);
    expect(paths()).toEqual([
      remote + version + "/" + file,
      remote + version + "/character-stats/1.json",
    ]);

    vi.setSystemTime(start + seasonSnapshotCacheTtlMs);
    seedRemoteSnapshotPointer({ version, statsPatches: [patch] });
    expect(await fetchSnapshotStatRows(patch)).toEqual([2]);
    expect(paths().slice(2)).toEqual([remote + "manifest.json", remote + next + "/" + file]);
  });

  it("ignores an invalid seed and resolves the pointer through the proxy", async () => {
    const { fetchRemoteSnapshotPointer, seedRemoteSnapshotPointer } =
      await import("@/features/season-recap/lib/seasonSnapshot");
    seedRemoteSnapshotPointer({ version: "../x", statsPatches: [patch] });
    mockFetch.mockResolvedValueOnce(pointer());
    expect(await fetchRemoteSnapshotPointer()).toEqual({ version, statsPatches: [patch] });
    expect(paths()).toEqual([remote + "manifest.json"]);
  });

  it.each([
    [6249, false],
    [6250, true],
  ] as const)(
    "applies the publication gate to %i remote games and reuses that version for rankings",
    async (totalGames, ready) => {
      vi.stubGlobal("window", undefined);
      vi.doMock("@/features/season-recap/lib/server/seasonSnapshot", async () => {
        const { fetchSnapshotStatRows } =
          await import("@/features/season-recap/lib/seasonSnapshot");
        return {
          readSnapshotStatRows: (targetPatch: string, ptr: { version: string; statsPatches: string[] } | null = null) =>
            ptr ? fetchSnapshotStatRows(targetPatch, ptr, async () => []) : Promise.resolve([]),
        };
      });
      const { fetchRemoteSnapshotPointer } =
        await import("@/features/season-recap/lib/seasonSnapshot");
      const { getPatches } = await import("@/features/patches/lib/getPatches");
      const { getCachedHomeMetaStats } = await import("@/features/home/lib/homeMetaServer");
      const target = "13.3";
      const compare = "13.2";
      const row = { characterNum: 1, tier: "DIAMOND", totalGames, patchVersion: target };
      mockFetch
        .mockResolvedValueOnce(pointer(version, ["13.4", target, compare]))
        .mockResolvedValueOnce(json([row]))
        .mockResolvedValueOnce(json([{ ...row, patchVersion: compare }]));
      const snapshot = await fetchRemoteSnapshotPointer();
      expect(await getPatches(snapshot)).toEqual(ready ? [target, compare] : [compare]);
      const stats = await getCachedHomeMetaStats(ready ? target : compare, snapshot);
      expect(stats).toMatchObject({
        patchVersion: ready ? target : compare,
        previousPatch: ready ? compare : null,
        collectedGames: totalGames,
      });
      expect(paths()).toEqual([
        base + "/manifest.json",
        base + "/" + version + "/stats/13.3.json",
        base + "/" + version + "/stats/13.2.json",
      ]);
    }
  );

  it("keeps the published 13.3 bundle available when the remote pointer still ends at 13.2", async () => {
    vi.stubGlobal("window", undefined);
    vi.doMock("@/features/season-recap/lib/server/seasonSnapshot", () =>
      import("./fixtures/seasonStats")
    );
    const { getPatches } = await import("@/features/patches/lib/getPatches");
    expect(await getPatches({ version, statsPatches: ["13.2"] })).toEqual(["13.3", "13.2"]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("reads bundled server rows from disk if a versioned remote file is unavailable", async () => {
    vi.stubGlobal("window", undefined);
    const patch = useBundledPatch();
    const { readSnapshotStatRows } =
      await import("@/features/season-recap/lib/server/seasonSnapshot");
    const { getCachedHomeMetaStats } = await import("@/features/home/lib/homeMetaServer");
    const { buildHomeMetaStats } = await import("@/features/home/lib/homeMetaSnapshot");
    const bundled = buildHomeMetaStats(patch, null, await readSnapshotStatRows(patch), []);
    expect(bundled.rows.length).toBeGreaterThan(0);
    mockFetch.mockRejectedValueOnce(new TypeError("offline"));
    const result = await getCachedHomeMetaStats(patch, { version, statsPatches: [patch] });
    expect(result).toEqual(bundled);
    expect(paths()).toEqual([`${base}/${version}/stats/${patch}.json`]);
  });

  it("reads character stats from the supplied version and retries after a bundled fallback", async () => {
    vi.stubGlobal("window", undefined);
    const patch = useBundledPatch();
    const { fetchCharacterStatsServer, getCachedCharacterStats } =
      await import("@/features/character/lib/characterStats");
    const snapshot = { version, statsPatches: [patch] };
    const bundled = await fetchCharacterStatsServer(1, patch, "DIAMOND_PLUS");
    mockFetch.mockRejectedValueOnce(new TypeError("offline"));
    expect(await getCachedCharacterStats(1, patch, "DIAMOND_PLUS", snapshot)).toEqual(bundled);

    const { readSnapshotStatRows } =
      await import("@/features/season-recap/lib/server/seasonSnapshot");
    const bundledRows = await readSnapshotStatRows(patch);
    const totalGames = bundledRows.reduce((sum, row) => sum + row.totalGames, 0) + 1;
    mockFetch.mockResolvedValueOnce(json([{ characterNum: 1, tier: "DIAMOND", totalGames }]));
    expect(await getCachedCharacterStats(1, patch, "DIAMOND_PLUS", snapshot)).toMatchObject({
      totalGames,
    });
    expect(paths()).toEqual(Array(2).fill(`${base}/${version}/stats/${patch}.json`));
  });

  it("shares the pointer, discovers new remote patches and loads a new version after expiry", async () => {
    const { fetchSnapshotStatRows, fetchSeasonSnapshot } = await import("@/features/season-recap/lib/seasonSnapshot");
    vi.useFakeTimers({ toFake: ["Date"] });
    const newPatch = "99.1";
    const newFile = "stats/" + newPatch + ".json";
    const next = "0123456789abcdef";
    mockFetch
      .mockResolvedValueOnce(pointer(version, [newPatch]))
      .mockResolvedValueOnce(json([1]))
      .mockResolvedValueOnce(json({}))
      .mockResolvedValueOnce(pointer(next, [newPatch]))
      .mockResolvedValueOnce(json([2]));
    const [rows] = await Promise.all([
      fetchSnapshotStatRows(newPatch),
      fetchSeasonSnapshot("character-stats/1.json"),
    ]);
    expect(rows).toEqual([1]);
    expect(await fetchSnapshotStatRows(newPatch)).toEqual([1]);
    vi.setSystemTime(Date.now() + 61_000);
    expect(await fetchSnapshotStatRows(newPatch)).toEqual([2]);
    expect(paths()).toEqual([
      remote + "manifest.json",
      remote + version + "/" + newFile,
      remote + version + "/character-stats/1.json",
      remote + "manifest.json",
      remote + next + "/" + newFile,
    ]);
  });

  it.each(["500", "network", "timeout", "unsafe version", "invalid patches"])(
    "falls back for manifest %s",
    async (mode) => {
      const { fetchSeasonSnapshot } = await import("@/features/season-recap/lib/seasonSnapshot");
      if (mode === "network") mockFetch.mockRejectedValueOnce(new TypeError("offline"));
      else if (mode === "timeout") {
        vi.useFakeTimers();
        mockFetch.mockImplementationOnce(
          (_url, init) =>
            new Promise((_resolve, reject) => {
              init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason), {
                once: true,
              });
            })
        );
        mockFetch.mockResolvedValueOnce(json(["local"]));
        const result = fetchSeasonSnapshot(file);
        await vi.advanceTimersByTimeAsync(3000);
        expect(await result).toEqual(["local"]);
        expect(paths()).toEqual([remote + "manifest.json", local + file]);
        return;
      } else if (mode === "unsafe version") mockFetch.mockResolvedValueOnce(pointer("../../../x"));
      else if (mode === "invalid patches")
        mockFetch.mockResolvedValueOnce(pointer(version, ["../../../x"]));
      else mockFetch.mockResolvedValueOnce(new Response(null, { status: 500 }));
      mockFetch.mockResolvedValueOnce(json(["local"]));
      expect(await fetchSeasonSnapshot(file)).toEqual(["local"]);
      expect(paths()).toEqual([remote + "manifest.json", local + file]);
    }
  );

  it("refreshes cached character history on the next lookup after the pointer expires", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { fetchStats } = await import("@/features/character/components/utils");
    const history = (totalGames: number) =>
      json({
        [patch]: {
          rows: [
            {
              characterNum: 1,
              bestWeapon: 1,
              tier: "DIAMOND",
              totalGames,
              totalWins: 1,
              totalTop3: 2,
              totalRP: 10,
              averageRank: 4,
              patchVersion: patch,
            },
          ],
          gamesByTier: { DIAMOND: totalGames },
        },
      });
    mockFetch
      .mockResolvedValueOnce(pointer())
      .mockResolvedValueOnce(history(12))
      .mockResolvedValueOnce(pointer("0000000000001234"))
      .mockResolvedValueOnce(history(30));
    expect((await fetchStats(1, patch, "DIAMOND"))?.totalGames).toBe(12);
    expect((await fetchStats(1, patch, "DIAMOND"))?.totalGames).toBe(12);
    vi.setSystemTime(Date.now() + 61_000);
    expect((await fetchStats(1, patch, "DIAMOND"))?.totalGames).toBe(30);
    expect(paths()).toHaveLength(4);
  });

  it("retries an unavailable remote file even after serving a local result", async () => {
    const { fetchSnapshotStatRows } = await import("@/features/season-recap/lib/seasonSnapshot");
    mockFetch
      .mockResolvedValueOnce(pointer())
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(json([1]))
      .mockResolvedValueOnce(json([2]));
    expect(await fetchSnapshotStatRows(patch)).toEqual([1]);
    expect(await fetchSnapshotStatRows(patch)).toEqual([2]);
    expect(paths()).toEqual([
      remote + "manifest.json",
      remote + version + "/" + file,
      local + file,
      remote + version + "/" + file,
    ]);
  });

  it("does not issue a local request when the caller cancels the remote request", async () => {
    const { fetchSeasonSnapshot } = await import("@/features/season-recap/lib/seasonSnapshot");
    const controller = new AbortController();
    mockFetch.mockResolvedValueOnce(pointer()).mockImplementationOnce(async () => {
      controller.abort();
      throw controller.signal.reason;
    });
    await expect(fetchSeasonSnapshot(file, controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(paths()).toHaveLength(2);
  });

  it("prefers bundled local rows over a stale remote snapshot with fewer totalGames", async () => {
    const { fetchSnapshotStatRows } = await import("@/features/season-recap/lib/seasonSnapshot");
    const makeRow = (totalGames: number) => ({
      characterNum: 1,
      bestWeapon: 1,
      totalGames,
      totalWins: 1,
      totalRP: 10,
      totalTop3: 2,
      averageRank: 4,
      tier: "DIAMOND",
      patchVersion: patch,
    });
    const localRows = [makeRow(65_108)];
    const staleRemote = [makeRow(4_881)];
    const freshRemote = [makeRow(70_000)];
    const readLocalRows = vi.fn().mockResolvedValue(localRows);

    mockFetch.mockResolvedValueOnce(json(staleRemote));
    expect(
      await fetchSnapshotStatRows(patch, { version, statsPatches: [patch] }, readLocalRows)
    ).toEqual(localRows);

    mockFetch.mockResolvedValueOnce(json(freshRemote));
    expect(
      await fetchSnapshotStatRows(
        patch,
        { version: "0000000000009999", statsPatches: [patch] },
        readLocalRows
      )
    ).toEqual(freshRemote);
  });

  it("keeps bundled 13.3 rankings when the remote pointer serves a smaller stale 13.3 snapshot", async () => {
    vi.stubGlobal("window", undefined);
    vi.doMock("@/features/season-recap/lib/server/seasonSnapshot", () =>
      import("./fixtures/seasonStats")
    );
    const { fetchRemoteSnapshotPointer } =
      await import("@/features/season-recap/lib/seasonSnapshot");
    const { getPatches } = await import("@/features/patches/lib/getPatches");
    const { getCachedHomeMetaStats } = await import("@/features/home/lib/homeMetaServer");
    const staleRow = { characterNum: 1, tier: "DIAMOND", totalGames: 4_881, patchVersion: "13.3" };
    mockFetch
      .mockResolvedValueOnce(pointer(version, ["13.3", "13.2"]))
      .mockResolvedValueOnce(json([staleRow]))
      .mockResolvedValueOnce(json([{ ...staleRow, patchVersion: "13.2" }]));

    const snapshot = await fetchRemoteSnapshotPointer();
    expect(await getPatches(snapshot)).toEqual(["13.3", "13.2"]);
    const stats = await getCachedHomeMetaStats("13.3", snapshot);
    expect(stats.patchVersion).toBe("13.3");
    expect(stats.collectedGames).toBe(251_795);
  });

  it.each([false, true])(
    "keeps remote-only stats and builds when the local archive is older (stale flag: %s)",
    async (stale) => {
      vi.stubEnv(
        "NEXT_PUBLIC_BUNDLED_SEASON_SNAPSHOT",
        JSON.stringify({ version: "0123456789abcdef", statsPatches: ["12.7"] })
      );
      const { gzipSync } = await import("node:zlib");
      const { fetchSeasonSnapshot, fetchSnapshotStatRows, markRemoteSnapshotStale } =
        await import("@/features/season-recap/lib/seasonSnapshot");
      if (stale) markRemoteSnapshotStale(version);
      const build = "builds/traits/" + patch + "-1.json.gz";
      mockFetch
        .mockResolvedValueOnce(pointer())
        .mockResolvedValueOnce(new Response(new Uint8Array(gzipSync('[["remote-trait"]]'))))
        .mockResolvedValueOnce(json([{ totalGames: 42 }]));

      expect(await fetchSeasonSnapshot(build)).toEqual([["remote-trait"]]);
      expect(await fetchSnapshotStatRows(patch)).toEqual([{ totalGames: 42 }]);
      expect(paths()).toEqual([
        remote + "manifest.json",
        remote + version + "/" + build,
        remote + version + "/" + file,
      ]);
    }
  );

  it("prefers bundled build snapshots over a stale remote snapshot with fewer totalGames", async () => {
    const { gzipSync } = await import("node:zlib");
    const { fetchSeasonSnapshot } = await import("@/features/season-recap/lib/seasonSnapshot");
    const equipFile = "builds/equipment/" + patch + "-1.json.gz";
    const skillFile = "builds/skills/" + patch + "-1.json.gz";
    mockFetch.mockImplementation((url) => {
      const u = String(url);
      if (u === remote + "manifest.json") return Promise.resolve(pointer());
      if (u === remote + version + "/" + file) {
        return Promise.resolve(json([{ totalGames: 4_881 }]));
      }
      if (u === local + file) {
        return Promise.resolve(json([{ totalGames: 356_467 }]));
      }
      if (u === local + equipFile) {
        return Promise.resolve(new Response(new Uint8Array(gzipSync(JSON.stringify([["bundled-equip"]])))));
      }
      if (u === local + skillFile) {
        return Promise.resolve(
          new Response(new Uint8Array(gzipSync(JSON.stringify({ orders: ["bundled-skill"] }))))
        );
      }
      return Promise.reject(new Error("Unexpected URL: " + u));
    });

    const [equip, skill] = await Promise.all([
      fetchSeasonSnapshot(equipFile),
      fetchSeasonSnapshot(skillFile),
    ]);
    expect(equip).toEqual([["bundled-equip"]]);
    expect(skill).toEqual({ orders: ["bundled-skill"] });
    expect(paths()).toEqual([
      remote + "manifest.json",
      remote + version + "/" + file,
      local + file,
      local + equipFile,
      local + skillFile,
    ]);
  });

  it("marks stale remote version from client fetchSnapshotStatRows and keeps character-stats local", async () => {
    const { fetchSnapshotStatRows, fetchSeasonSnapshot } =
      await import("@/features/season-recap/lib/seasonSnapshot");
    const charFile = "character-stats/1.json";
    mockFetch.mockImplementation((url) => {
      const u = String(url);
      if (u === remote + "manifest.json") return Promise.resolve(pointer());
      if (u === remote + version + "/" + file) return Promise.resolve(json([{ totalGames: 4_881 }]));
      if (u === local + file) return Promise.resolve(json([{ totalGames: 356_467 }]));
      if (u === local + charFile) return Promise.resolve(json({ [patch]: { rows: [] } }));
      return Promise.reject(new Error("Unexpected URL: " + u));
    });

    expect(await fetchSnapshotStatRows(patch)).toEqual([{ totalGames: 356_467 }]);
    expect(await fetchSeasonSnapshot(charFile)).toEqual({ [patch]: { rows: [] } });
    expect(paths()).toEqual([
      remote + "manifest.json",
      remote + version + "/" + file,
      local + file,
      local + charFile,
    ]);
  });
});
