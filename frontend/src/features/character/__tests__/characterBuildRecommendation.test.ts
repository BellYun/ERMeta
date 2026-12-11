import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadSnapshotBuildRecommendation,
  loadSnapshotSkills,
  loadSnapshotTraitPresets,
  loadSnapshotTraits,
} from "@/features/character/lib/characterBuildSnapshot";
import { fetchSeasonSnapshot } from "@/features/season-recap/lib/seasonSnapshot";

vi.mock("@/features/season-recap/lib/seasonSnapshot", () => ({ fetchSeasonSnapshot: vi.fn() }));

const selection = {
  characterCode: 10,
  patchVersion: "12.1",
  tier: "DIAMOND_PLUS",
  bestWeapon: 1,
  mainCore: 7100201,
};

type EquipmentRow = [
  string,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number,
  number,
  number,
  number,
];
type TraitRow = [
  string,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number,
  number,
];

const equipmentRow = (overrides: Partial<EquipmentRow> = {}): EquipmentRow =>
  Object.assign(
    ["DIAMOND", 7100201, 110412, 202407, 201403, 203404, 204405, 100, 20, 300, 4000],
    overrides
  ) as EquipmentRow;

const traitRow = (overrides: Partial<TraitRow> = {}): TraitRow =>
  Object.assign(
    ["DIAMOND", 1, 7100201, 7110101, 7110401, 7010501, 7011101, 50, 10],
    overrides
  ) as TraitRow;

function snapshots(equipment: EquipmentRow[] | null, traits: TraitRow[] | null) {
  vi.mocked(fetchSeasonSnapshot).mockImplementation(async (file) =>
    file.includes("/equipment/") ? equipment : traits
  );
}

beforeEach(() => vi.resetAllMocks());

describe("static build recommendation", () => {
  it("uses only the selected tier, weapon and core, and ranks complete builds by RP", async () => {
    snapshots(
      [
        equipmentRow(),
        equipmentRow({ 2: 110501, 10: 6000 }),
        equipmentRow({ 0: "GOLD", 10: 99999 }),
        equipmentRow({ 1: 7200301, 10: 99999 }),
        equipmentRow({ 2: 119301, 10: 99999 }), // Different weapon type.
        equipmentRow({ 4: null, 10: 99999 }),
        equipmentRow({ 2: 110101, 10: 99999 }), // Unfinished common weapon.
      ],
      [traitRow(), traitRow({ 1: 20, 7: 999 }), traitRow({ 2: 7200301, 7: 999 })]
    );

    const result = await loadSnapshotBuildRecommendation({ ...selection, patchVersion: "13.3" });
    expect(result.equipment).toMatchObject({
      mainCore: 7100201,
      weapon: 110501,
      chest: 202407,
      head: 201403,
      arm: 203404,
      leg: 204405,
      totalGames: 100,
      pickRate: 50,
      winRate: 20,
      averageRank: 3,
    });
    expect(result.traits).toEqual([7100201, 7110101, 7110401, 7010501, 7011101]);
    expect(fetchSeasonSnapshot).toHaveBeenCalledWith("builds/equipment/13.3-10.json.gz", undefined);
    expect(fetchSeasonSnapshot).toHaveBeenCalledWith("builds/traits/13.3-10.json.gz", undefined);
  });

  it("aggregates recorded trait sets across cumulative tiers without fabricating a combination", async () => {
    const recordedSet = [7100201, 7111001, 7110601, 7211001, 7210401];
    snapshots(
      [],
      [
        traitRow(),
        traitRow({ 3: 7111001, 4: 7110601, 5: 7211001, 6: 7210401, 7: 30 }),
        traitRow({ 0: "MITHRIL", 3: 7111001, 4: 7110601, 5: 7211001, 6: 7210401, 7: 30 }),
        traitRow({ 0: "GOLD", 7: 999 }),
        traitRow({ 3: 7111101, 7: 0 }),
      ]
    );
    const result = await loadSnapshotBuildRecommendation(selection);
    expect(result.equipment).toBeNull();
    expect(result.traits).toEqual(recordedSet);
    expect(result.traitStats?.totalGames).toBe(60);
    expect(result.traitStats?.winRate).toBeCloseTo(100 / 3);
    expect(
      (await loadSnapshotBuildRecommendation({ ...selection, tier: "DIAMOND" })).traits
    ).toEqual([7100201, 7110101, 7110401, 7010501, 7011101]);
  });

  it("matches the trait set to the recommended equipment core when no lab core is selected", async () => {
    snapshots([equipmentRow()], [traitRow(), traitRow({ 2: 7200301, 7: 999 })]);
    expect(
      (await loadSnapshotBuildRecommendation({ ...selection, mainCore: null })).traits?.[0]
    ).toBe(7100201);
  });

  it("keeps equipment empty when the selected trait has no complete build, preserving selected runes", async () => {
    snapshots(
      [
        equipmentRow({ 4: null }), // The selected trait has no complete set.
        equipmentRow({ 1: 7200301, 7: 300, 10: 3000 }),
        equipmentRow({ 1: 7000201, 2: 110501, 7: 80, 10: 99999 }),
        equipmentRow({ 1: 7200301, 2: 119301, 7: 999 }), // Another weapon.
        equipmentRow({ 0: "GOLD", 1: 7200301, 7: 999 }),
      ],
      [traitRow(), traitRow({ 2: 7200301, 7: 999 })]
    );
    const result = await loadSnapshotBuildRecommendation(selection);
    expect(result.equipmentFallback).not.toBe(true);
    expect(result.equipment).toBeNull();
    expect(result.traits).toEqual([7100201, 7110101, 7110401, 7010501, 7011101]);
    expect(result.traitStats?.totalGames).toBe(50);
    expect(fetchSeasonSnapshot).toHaveBeenCalledTimes(2); // Reuse the downloaded tuples.
  });

  it("keeps a less popular selected-core build ahead of another core and switches the complete set", async () => {
    snapshots(
      [equipmentRow(), equipmentRow({ 1: 7200301, 2: 110501, 7: 900, 10: 90000 })],
      [traitRow(), traitRow({ 2: 7200301, 3: 7210101 })]
    );
    const first = await loadSnapshotBuildRecommendation(selection);
    const second = await loadSnapshotBuildRecommendation({ ...selection, mainCore: 7200301 });
    expect(first.equipment?.weapon).toBe(110412);
    expect(first.traits?.[0]).toBe(7100201);
    expect(first.equipmentFallback).not.toBe(true);
    expect(second.equipment?.weapon).toBe(110501);
    expect(second.traits?.slice(0, 2)).toEqual([7200301, 7210101]);
    expect(second.equipmentFallback).not.toBe(true);
  });

  it("never uses another trait even when it has many more tuples, or incomplete equipment", async () => {
    snapshots(
      [
        ...Array.from({ length: 201 }, () => equipmentRow({ 1: 7200301 })),
        equipmentRow({ 1: 7000201, 2: 110501, 7: 30000 }),
      ],
      [traitRow()]
    );
    expect((await loadSnapshotBuildRecommendation(selection)).equipment).toBeNull();
    snapshots([equipmentRow({ 4: null }), equipmentRow({ 1: 7200301, 2: 110101 })], [traitRow()]);
    const result = await loadSnapshotBuildRecommendation(selection);
    expect(result.equipment).toBeNull();
    expect(result.equipmentFallback).not.toBe(true);
    expect(result.traits?.[0]).toBe(selection.mainCore);
  });

  it("aggregates detailed primary and secondary traits for only the selected core, even within one tree", async () => {
    snapshots(
      [],
      [
        traitRow({ 7: 50, 8: 10 }),
        traitRow({ 2: 7100101, 3: 7111001, 7: 999, 8: 999 }),
        traitRow({ 2: 7200301, 7: 999, 8: 999 }),
      ]
    );
    const result = await loadSnapshotTraits(selection);
    expect(result.builds).toHaveLength(1);
    expect(result.builds[0].totalGames).toBe(50);
    expect(result.builds[0].groupWinRate).toBe(20);
    expect(
      result.builds[0].mainCoreOptions.find((option) => option.code === 7100101)?.totalGames
    ).toBe(0);
    expect(
      result.builds[0].sub1Options.find((option) => option.code === 7111001)?.totalGames ?? 0
    ).toBe(0);
    expect((await loadSnapshotTraits({ ...selection, mainCore: 7000201 })).builds).toEqual([]);
  });

  it("computes preset rates across all recorded rune sets for exactly the selected weapon and tiers", async () => {
    snapshots(
      [],
      [
        traitRow({ 7: 50, 8: 10 }),
        traitRow({ 0: "MITHRIL", 3: 7111001, 7: 50, 8: 0 }),
        traitRow({ 2: 7200301, 7: 100, 8: 30 }),
        traitRow({ 1: 20, 7: 999 }),
        traitRow({ 0: "GOLD", 7: 999 }),
        traitRow({ 2: null, 7: 999 }),
        traitRow({ 7: 0 }),
      ]
    );
    expect(await loadSnapshotTraitPresets(selection)).toEqual([
      { mainCore: 7100201, totalGames: 100, pickRate: 50, winRate: 10 },
      { mainCore: 7200301, totalGames: 100, pickRate: 50, winRate: 30 },
    ]);
  });

  it("switches skill orders with the core and leaves missing core samples empty", async () => {
    vi.mocked(fetchSeasonSnapshot).mockResolvedValue({
      orders: [
        ["DIAMOND", 1, 7100201, [1010200, 1010300], 50, 5, 2000],
        ["DIAMOND", 1, 7200301, [1010400, 1010200], 900, 90, 36000],
        ["GOLD", 1, 7100201, [1010400], 999, 90, 36000],
        ["DIAMOND", 20, 7100201, [1010400], 999, 90, 36000],
      ],
      tactical: [],
    });
    expect((await loadSnapshotSkills(selection)).skillOrders[0]).toMatchObject({
      skills: [1010200, 1010300],
      totalGames: 50,
      pickRate: 100,
    });
    expect(
      (await loadSnapshotSkills({ ...selection, mainCore: 7200301 })).skillOrders[0].skills
    ).toEqual([1010400, 1010200]);
    expect((await loadSnapshotSkills({ ...selection, mainCore: 7000201 })).skillOrders).toEqual([]);
  });

  it("keeps missing snapshots, missing traits and zero-valued equipment metrics distinct", async () => {
    snapshots(null, null);
    expect(await loadSnapshotBuildRecommendation(selection)).toEqual({
      equipment: null,
      traits: null,
      traitStats: null,
    });
    snapshots([equipmentRow({ 8: 0, 9: 0, 10: 0 })], []);
    const result = await loadSnapshotBuildRecommendation(selection);
    expect(result.equipment?.winRate).toBe(0);
    expect(result.equipment?.averageRank).toBe(0);
    expect(result.traits).toBeNull();
    vi.mocked(fetchSeasonSnapshot).mockClear();
    expect(
      await loadSnapshotBuildRecommendation({ ...selection, patchVersion: "../invalid" })
    ).toEqual({ equipment: null, traits: null, traitStats: null });
    expect(fetchSeasonSnapshot).not.toHaveBeenCalled();
  });
});
