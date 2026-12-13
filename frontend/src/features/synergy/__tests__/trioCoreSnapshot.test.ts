import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import trioCoresSnapshot from "@/data/trio-cores-snapshot.json";
import { loadSnapshotCoreVariants } from "@/features/synergy/lib/trioCoreSnapshot";
import { trioWeaponTupleToResult } from "@/features/synergy/lib/trioWeaponTuple";

const MOCK_SHARDS: Record<string, unknown> = {
  [`/data/trio-cores/${trioCoresSnapshot.version}/0.json.gz`]: {
    "24:21|85:13|92:7": [
      [
        7,
        [
          [7000201, 7200301, 7000501, 2, 0, -4, 7],
          [7200201, 7200301, 7000501, 1, 0, 49, 4],
        ],
      ],
    ],
    "17:5|42:24|84:18": [
      [
        7,
        [
          [7000501, 7200201, 7000401, 44, 5, 1280.7777777777778, 192],
          [7000501, 7200201, 7100501, 4, 0, 102.22222222222223, 14],
        ],
      ],
    ],
  },
  [`/data/trio-cores/${trioCoresSnapshot.version}/4.json.gz`]: {
    "13:15|15:6|27:6": [[7, [[7200201, 7000501, 7300101, 1, 0, -179, 6]]]],
  },
};

function serveSnapshotFiles() {
  const fetchShard = vi.fn(async (path: string) => {
    const payload = MOCK_SHARDS[path];
    if (!payload) {
      return new Response(null, { status: 404 });
    }
    const bytes = gzipSync(Buffer.from(JSON.stringify(payload), "utf8"));
    return new Response(new Uint8Array(bytes));
  });
  vi.stubGlobal("fetch", fetchShard);
  return fetchShard;
}

afterEach(() => vi.unstubAllGlobals());

describe("loadSnapshotCoreVariants", () => {
  it("decodes merged 12.1–13.3 trait totals for allies in canonical order", async () => {
    const fetchShard = serveSnapshotFiles();
    const trio = trioWeaponTupleToResult([84, 18, 17, 5, 42, 24, 32, 3, 270, 138]);
    const rows = await loadSnapshotCoreVariants(trio, [
      { charCode: 84, weaponCode: null },
      { charCode: 17, weaponCode: 5 },
    ]);

    expect(fetchShard).toHaveBeenCalledWith(
      `/data/trio-cores/${trioCoresSnapshot.version}/0.json.gz`,
      { signal: undefined }
    );
    const combined = rows.find((row) => row.mainCore3 === 7000401);
    expect(combined).toMatchObject({
      character1: 17,
      mainCore1: 7000501,
      character2: 42,
      mainCore2: 7200201,
      character3: 84,
      totalGames: 44,
    });
    expect(combined?.winRate).toBeCloseTo((5 / 44) * 100);
    expect(combined?.averageRP).toBeCloseTo(1280.7777777777778 / 44 / 3);
    expect(combined?.averageRank).toBeCloseTo(192 / 44);
    expect(rows).toHaveLength(2);
  });

  it("returns both 13.3 core variants for the same canonical trio", async () => {
    serveSnapshotFiles();
    const trio = trioWeaponTupleToResult([24, 21, 85, 13, 92, 7, 2, 0, -4, 7]);
    const rows = await loadSnapshotCoreVariants(trio, [
      { charCode: 92, weaponCode: 7 },
      { charCode: 24, weaponCode: 21 },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      mainCore1: 7200201,
      mainCore2: 7200301,
      mainCore3: 7000501,
      totalGames: 1,
      winRate: 0,
      averageRank: 4,
    });
    expect(rows[0].averageRP).toBeCloseTo(49 / 3);
    expect(rows[1]).toMatchObject({
      mainCore1: 7000201,
      mainCore2: 7200301,
      mainCore3: 7000501,
      totalGames: 2,
      winRate: 0,
      averageRank: 3.5,
    });
    expect(rows[1].averageRP).toBeCloseTo(-4 / 2 / 3);
  });

  it("serves a patch-only trio for all three ally pairs from one shard request", async () => {
    const fetchShard = serveSnapshotFiles();
    const trio = trioWeaponTupleToResult([13, 15, 15, 6, 27, 6, 1, 0, -179, 6]);
    const members = [
      { charCode: 13, weaponCode: 15 },
      { charCode: 15, weaponCode: 6 },
      { charCode: 27, weaponCode: 6 },
    ];
    for (const omitted of members) {
      const rows = await loadSnapshotCoreVariants(
        trio,
        members.filter((member) => member !== omitted)
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        mainCore1: 7200201,
        mainCore2: 7000501,
        mainCore3: 7300101,
        totalGames: 1,
      });
    }
    expect(fetchShard).toHaveBeenCalledTimes(1);
    expect(fetchShard).toHaveBeenCalledWith(
      `/data/trio-cores/${trioCoresSnapshot.version}/4.json.gz`,
      { signal: undefined }
    );
  });
});
