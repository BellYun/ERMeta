import { describe, expect, it, vi, afterEach } from "vitest";
import trioSnapshot from "@/data/trio-builder-snapshot.json";
import { comparePerformanceTierStats } from "@/features/character/lib/tierScoring";
import {
  buildTeamAssignments,
  indexTeamMetrics,
  loadTeamMetrics,
  normalizePools,
  sortTeamAssignments,
  teamKey,
  type TeamMetrics,
  type TeamPools,
} from "@/features/synergy/lib/trioBuilder";
import { groupTrioWeaponResults } from "@/features/synergy/lib/trioWeaponGrouping";
import { trioWeaponTupleToResult, type CachedTrioWeaponTuple } from "@/features/synergy/lib/trioWeaponTuple";
const a = { charCode: 1, weaponCode: 14 };
const b = { charCode: 2, weaponCode: 9 };
const c = { charCode: 3, weaponCode: 16 };
afterEach(() => vi.unstubAllGlobals());
describe("trio builder", () => {
  it("enumerates assignments, preserving player roles and missing statistics while excluding duplicate characters", () => {
    const pools: TeamPools = [
      [a, b],
      [a, b],
      [c, a],
    ];
    const rows = buildTeamAssignments(pools, new Map());
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.members)).toEqual([
      [a, b, c],
      [b, a, c],
    ]);
    expect(rows.every((r) => r.metrics === null)).toBe(true);
  });
  it("deduplicates overlapping buckets and combines Alex weapons with weighted raw totals", () => {
    const row: CachedTrioWeaponTuple = [1, 14, 2, 9, 27, 5, 10, 2, 300, 40];
    const other: CachedTrioWeaponTuple = [1, 14, 2, 9, 27, 9, 30, 3, -180, 180];
    const metrics = indexTeamMetrics([row, row, other]);
    expect(metrics.get(teamKey([a, b, { charCode: 27, weaponCode: 0 }]))).toEqual({
      totalGames: 40,
      winRate: 12.5,
      averageRP: 1,
      averageRank: 5.5,
      rankCounts: null,
      dayKills: null,
      traitVariants: [row, other].map(trioWeaponTupleToResult),
    });
  });
  it("matches recommendation chart aggregation and keeps raw weapon variants", () => {
    const row: CachedTrioWeaponTuple = [
      1,
      14,
      2,
      9,
      27,
      5,
      10,
      2,
      300,
      40,
      [2, 1, 0, 1, 0, 0, 0, 0],
      [1, 3, 2, 0],
    ];
    const other: CachedTrioWeaponTuple = [
      1,
      14,
      2,
      9,
      27,
      9,
      30,
      3,
      -180,
      180,
      [3, 0, 2, 0, 1, 0, 0, 0],
      [6, 3, 7, 2],
    ];
    const legacy: CachedTrioWeaponTuple = [1, 14, 2, 9, 27, 16, 50, 10, 300, 200];
    const duplicate: CachedTrioWeaponTuple = [
      27,
      5,
      2,
      9,
      1,
      14,
      ...row.slice(6),
    ] as CachedTrioWeaponTuple;
    const traitVariants = [row, other, legacy].map(trioWeaponTupleToResult);
    const [detail] = groupTrioWeaponResults(traitVariants);
    const metrics = indexTeamMetrics([row, duplicate, other, legacy]).get(
      teamKey([a, b, { charCode: 27, weaponCode: 0 }])
    );
    expect(metrics).toMatchObject({
      totalGames: 90,
      rankCounts: [5, 1, 2, 1, 1, 0, 0, 0],
      dayKills: [4, 3, 5, 1.2],
      traitVariants,
    });
    expect(metrics?.rankCounts).toEqual(detail.rankCounts);
    expect(metrics?.dayKills).toEqual(detail.dayKills);
  });
  it("validates saved pools and removes duplicates without accepting unknown weapons", () => {
    expect(
      normalizePools([[a, a, { charCode: 1, weaponCode: 999 }, null], [b], "oops"], [a, b, c])
    ).toEqual([[a], [b], []]);
  });
  it("sorts ranks ascending and keeps absent statistics last without mutating", () => {
    const rows = buildTeamAssignments(
      [[a], [b], [c, { charCode: 4, weaponCode: 3 }]],
      indexTeamMetrics([[1, 14, 2, 9, 3, 16, 5, 1, -45, 20]])
    );
    const before = [...rows];
    expect(sortTeamAssignments([...rows].reverse(), "averageRP")[0]?.metrics?.averageRP).toBe(-3);
    expect(rows).toEqual(before);
  });
  it("sorts by the recommendation tier score with ten games as the sample threshold", () => {
    const members: [typeof a, typeof b, typeof c] = [a, b, c];
    const stats = (totalGames: number, averageRP: number, winRate: number): TeamMetrics => ({
      totalGames,
      averageRP,
      winRate,
      averageRank: 4,
      rankCounts: null,
      dayKills: null,
      traitVariants: [],
    });
    const rows = [
      { key: "no-data", members, metrics: null },
      { key: "few-games", members, metrics: stats(4, 100, 100) },
      { key: "higher-win-rate", members, metrics: stats(40, -10, 20) },
      { key: "small-sample", members, metrics: stats(9, 60, 60) },
      { key: "better-tier", members, metrics: stats(10, 24, 10) },
    ];
    const ranked = sortTeamAssignments(rows, "tierScore");
    expect(ranked.map(({ key }) => key)).toEqual([
      "better-tier",
      "higher-win-rate",
      "small-sample",
      "few-games",
      "no-data",
    ]);
    expect(ranked.slice(0, 4).map(({ metrics }) => metrics)).toEqual(
      rows.flatMap(({ metrics }) => (metrics ? [metrics] : [])).sort(comparePerformanceTierStats)
    );
    expect(rows[0]?.key).toBe("no-data");
  });
  it("fetches all buckets from the smallest pool and never asks for a truncated top-N result", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        version: 1,
        itemCount: 1,
        items: [[1, 14, 2, 9, 3, 16, 10, 2, 300, 40]],
      }),
    });
    vi.stubGlobal("fetch", fetcher);
    const { signal } = new AbortController();
    const metrics = await loadTeamMetrics([[a, b], [b], [c, a]], signal);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      `/data/trio-builder/${trioSnapshot.version}/2-9.json`,
      { signal }
    );
    expect(metrics.get(teamKey([a, b, c]))).toMatchObject({
      totalGames: 10,
      winRate: 20,
      averageRP: 10,
      averageRank: 4,
    });
  });
  it("fails the whole lookup instead of marking failed requests as missing statistics", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    await expect(loadTeamMetrics([[a], [b], [c]], new AbortController().signal)).rejects.toThrow();
  });
  it("loads the same merged team totals from each of its generated weapon buckets", async () => {
    const members = [
      { charCode: 8, weaponCode: 22 },
      { charCode: 52, weaponCode: 24 },
      { charCode: 87, weaponCode: 24 },
    ];
    const bucketPayload = {
      version: 1,
      itemCount: 1,
      items: [[8, 22, 52, 24, 87, 24, 159, 24, -3326.6, 692]],
    };
    const fetcher = vi.fn(async (_path: string) => ({
      ok: true,
      json: async () => bucketPayload,
    }));
    vi.stubGlobal("fetch", fetcher);
    let firstTeam: unknown;
    for (let index = 0; index < members.length; index++) {
      const [first, second, third] = members.slice(index).concat(members.slice(0, index));
      const metrics = await loadTeamMetrics(
        [[first], [second], [third]],
        new AbortController().signal
      );
      const team = metrics.get(teamKey(members));
      expect(team).toBeDefined();
      expect(team!.totalGames).toBe(159);
      if (!firstTeam) firstTeam = team;
      else expect(team).toEqual(firstTeam);
    }
    expect(fetcher.mock.calls.map(([path]) => path)).toEqual(
      members.map(
        ({ charCode, weaponCode }) =>
          `/data/trio-builder/${trioSnapshot.version}/${charCode}-${weaponCode}.json`
      )
    );
  });
});
