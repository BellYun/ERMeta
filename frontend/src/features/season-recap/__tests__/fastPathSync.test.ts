import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncFastPath } from "../../../../scripts/fast-path-sync.mjs";
import { BASE_VERSION } from "../../../../scripts/lib/bundled-season-snapshot.mjs";
import { pruneSnapshots, retainedVersions } from "../../../../scripts/supabase-snapshot-store.mjs";

const env = {
  NEXT_PUBLIC_SUPABASE_URL: "https://project.example/",
  SUPABASE_SERVICE_ROLE_KEY: "test-key",
  SUPABASE_SEASON_SNAPSHOT_BUCKET: "snapshots",
};
const endpoint = "/storage/v1/object";
const base = "0123456789abcdef";
const key = "manifest.json";
const patch = "13.2";

function row(characterNum: number, totalGames = 10, patchVersion = patch) {
  return {
    patchVersion,
    characterNum,
    bestWeapon: 1,
    tier: "DIAMOND",
    totalGames,
    totalTop3: 2,
    totalWins: 1,
    totalRP: 25,
    averageRank: 3,
  };
}
function bundle(stats = [row(1), row(2)], patchVersion = patch) {
  const equipment = { 1: [["DIAMOND", null, 42, null, null, null, null, 10, 1, 40, 25]] };
  return { patchVersion, stats, equipment, traits: {}, skills: {} };
}

let root: string, frontend: string, input: string, stateFile: string;
let objects: Map<string, Buffer>;
const options = () => ({ patch, bundle: input, stateFile, minIntervalMinutes: 0 });
const write = (file: string, value: unknown) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value));
};

function fakeBucket(fail?: (method: string, name: string) => number | undefined) {
  const requests = vi.fn(async (url: string, init: RequestInit = {}) => {
    const target = new URL(url);
    expect(target.origin).toBe("https://project.example");
    const name = target.pathname.replace(endpoint + "/snapshots/", "");
    const method = init.method ?? "GET";
    const status = fail?.(method, name);
    if (status) return new Response(null, { status });
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe("Bearer test-key");
    expect(headers.get("apikey")).toBe("test-key");
    if (target.pathname === endpoint + "/list/snapshots") {
      expect(method).toBe("POST");
      const { prefix, offset, limit } = JSON.parse(String(init.body));
      const children = new Map();
      for (const object of objects.keys()) {
        const folder = prefix ? prefix + "/" : "";
        if (!object.startsWith(folder)) continue;
        const [name, child] = object.slice(folder.length).split("/");
        children.set(name, { name, id: child ? null : "file-id" });
      }
      const rows = [...children.values()].sort((a, b) => a.name.localeCompare(b.name));
      return Response.json(rows.slice(offset, offset + limit));
    }
    if (method === "DELETE") {
      expect(target.pathname).toBe(endpoint + "/snapshots");
      const { prefixes } = JSON.parse(String(init.body));
      expect(prefixes.length).toBeLessThanOrEqual(1000);
      for (const path of prefixes) objects.delete(path);
      return Response.json([]);
    }
    expect(target.pathname.startsWith(endpoint + "/snapshots/")).toBe(true);
    if (method === "POST") {
      expect(headers.get("x-upsert")).toBe("true");
      expect(headers.get("content-type")).toBe(
        name.endsWith(".gz") ? "application/gzip" : "application/json"
      );
      expect(headers.get("cache-control")).toBe("max-age=" + (name === key ? 10800 : 31536000));
      objects.set(name, Buffer.from(init.body as Buffer));
      return Response.json({ Key: name });
    }
    expect(method).toBe("GET");
    return objects.has(name)
      ? new Response(objects.get(name))
      : Response.json({ statusCode: "404", message: "Object not found" }, { status: 400 });
  });
  vi.stubGlobal("fetch", requests);
  return requests;
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "supabase-fast-path-test-"));
  frontend = path.join(root, "repo/frontend");
  input = path.join(root, "input.json");
  stateFile = path.join(root, "state.json");
  write(path.join(frontend, "src/data/season-stats-snapshot.json"), {
    version: base,
    statsPatches: [patch],
  });
  write(path.join(frontend, "public/data/season-stats", base, "stats/13.2.json"), [row(1), row(2)]);
  write(input, bundle());
  objects = new Map();
});
afterEach(() => {
  vi.unstubAllGlobals();
  rmSync(root, { recursive: true, force: true });
});

describe("Supabase fast path", () => {
  it("stages offline, publishes the pointer last, then skips identical input", async () => {
    const requests = fakeBucket();
    const dryRun = await syncFastPath({ ...options(), dryRun: true }, frontend, {});
    expect(dryRun).toMatchObject({ status: "dry_run", totalGames: 20, characterCount: 2 });
    expect(requests).not.toHaveBeenCalled();
    expect(existsSync(stateFile)).toBe(false);
    const result = await syncFastPath(options(), frontend, env);
    expect(result).toEqual({ ...dryRun, status: "published" });
    const shard = objects.get(`${result.version}/builds/equipment/13.2-1.json.gz`)!;
    expect(JSON.parse(gunzipSync(shard).toString())).toEqual(bundle().equipment[1]);
    expect([...objects.keys()].at(-1)).toBe(key);
    expect(JSON.parse(readFileSync(stateFile, "utf8")).lastInputHash).toBe(
      createHash("sha256").update(readFileSync(input)).digest("hex")
    );
    requests.mockClear();
    for (const dryRun of [false, true]) {
      expect(await syncFastPath({ ...options(), dryRun }, frontend, env)).toMatchObject({
        status: "skipped",
      });
    }
    expect(await syncFastPath(options(), frontend, {})).toMatchObject({ status: "skipped" });
    expect(requests).not.toHaveBeenCalled();
    expect(
      await syncFastPath({ ...options(), dryRun: true, force: true }, frontend, env)
    ).toMatchObject({ status: "dry_run" });
    expect(
      JSON.parse(readFileSync(path.join(frontend, "src/data/season-stats-snapshot.json"), "utf8"))
        .version
    ).toBe(base);
    expect(existsSync(path.join(frontend, "public/data/season-stats", result.version))).toBe(false);
  });

  it("seeds an empty bucket from the shipped archive when the source manifest is newer", async () => {
    write(path.join(frontend, "src/data/season-stats-snapshot.json"), {
      version: "abcdef0123456789",
      statsPatches: [patch, "12.7"],
    });
    const legacy = [row(1, 12, "12.7")];
    write(path.join(frontend, "public/data/season-stats", BASE_VERSION, "stats/12.7.json"), legacy);
    fakeBucket();
    const { version } = await syncFastPath(options(), frontend, env);
    expect(JSON.parse(objects.get(key)!.toString())).toMatchObject({
      statsPatches: [patch, "12.7"],
      fastPath: { baseVersion: BASE_VERSION },
    });
    expect(JSON.parse(objects.get(version + "/stats/12.7.json")!.toString())).toEqual(legacy);
  });

  it("checks the default cooldown before reading input and force bypasses both shortcuts", async () => {
    fakeBucket();
    await syncFastPath(options(), frontend, env);
    const state = JSON.parse(readFileSync(stateFile, "utf8"));
    const date = vi.spyOn(Date, "now");
    try {
      date.mockReturnValue(state.lastUploadedAt + 49 * 60_000);
      const requests = fakeBucket();
      expect(
        await syncFastPath({ patch, bundle: input + ".missing", stateFile }, frontend, env)
      ).toMatchObject({ status: "cooldown" });
      date.mockReturnValue(state.lastUploadedAt + 170 * 60_000);
      expect(await syncFastPath({ patch, bundle: input, stateFile }, frontend, env)).toMatchObject({
        status: "skipped",
      });
      expect(requests).not.toHaveBeenCalled();
      expect(
        await syncFastPath({ ...options(), minIntervalMinutes: 60, force: true }, frontend, env)
      ).toMatchObject({ status: "published" });
    } finally {
      date.mockRestore();
    }
  });

  it("selects the most recently published distinct hashes, including a republished version", () => {
    const versions = ["8", "f", "1", "b"].map((v) => v.repeat(16));
    const [current, previous] = versions;
    expect(
      retainedVersions(
        current,
        {
          version: previous,
          fastPath: { retainedVersions: [previous, versions[2], current, versions[3]] },
        },
        3
      )
    ).toEqual([current, previous, versions[2]]);
  });

  it("removes expired and unfinished hash folders recursively, including paginated nested objects", async () => {
    fakeBucket();
    const versions = [];
    for (const games of [10, 20, 30]) {
      write(input, bundle([row(1, games), row(2, games)]));
      versions.push((await syncFastPath(options(), frontend, env)).version);
    }
    for (let i = 0; i < 1005; i++) objects.set(versions[0] + "/nested/" + i, Buffer.from("x"));
    objects.set("0".repeat(16) + "/partial.json", Buffer.from("{}"));
    objects.set("manual/notes.json", Buffer.from("{}"));
    objects.set("f".repeat(16), Buffer.from("{}")); // a root file, not a folder
    write(input, bundle([row(1, 40), row(2, 40)]));
    const result = await syncFastPath(options(), frontend, env);
    expect(result.status).toBe("published");
    const retained = JSON.parse(objects.get(key)!.toString()).fastPath.retainedVersions;
    expect(retained).toEqual([result.version, versions[2], versions[1]]);
    expect([...objects.keys()].some((k) => k.startsWith(versions[0] + "/"))).toBe(false);
    expect(objects.has("0".repeat(16) + "/partial.json")).toBe(false);
    for (const v of retained) expect(objects.has(v + "/stats/13.2.json")).toBe(true);
    expect(objects.has("manual/notes.json") && objects.has("f".repeat(16))).toBe(true);
  });

  it("keeps the newest unrecorded rollback folder when migrating an older pointer", async () => {
    const [active, recent, oldest] = ["1", "b", "f"].map((v) => v.repeat(16));
    const store = {
      list: async (prefix: string) =>
        prefix
          ? [
              {
                name: "files.json",
                id: "file",
                updated_at: prefix === recent ? "2026-12-02" : "2026-12-01",
              },
            ]
          : [oldest, recent, active].map((name) => ({ name, id: null })),
      remove: vi.fn(),
    };
    await pruneSnapshots(store, [active], 2);
    expect(store.remove.mock.calls).toEqual([[[oldest + "/files.json"]]]);
  });

  it("retries cleanup after a pointer commit without advancing local success state prematurely", async () => {
    const opts = { ...options(), keepSnapshots: 1 };
    fakeBucket();
    const first = await syncFastPath(opts, frontend, env);
    const before = readFileSync(stateFile);
    write(input, bundle([row(1, 25), row(2)]));
    fakeBucket((method) => (method === "DELETE" ? 503 : undefined));
    await expect(syncFastPath(opts, frontend, env)).rejects.toThrow("retention failed");
    const current = JSON.parse(objects.get(key)!.toString()).version;
    expect(current).not.toBe(first.version);
    expect(objects.has(current + "/stats/13.2.json")).toBe(true);
    expect(readFileSync(stateFile)).toEqual(before);
    fakeBucket();
    expect(await syncFastPath(opts, frontend, env)).toMatchObject({
      status: "published",
      version: current,
    });
    expect(objects.has(first.version + "/files.json")).toBe(false);
  });

  it("refuses to overwrite a state file in the checkout", async () => {
    const manifestFile = path.join(frontend, "src/data/season-stats-snapshot.json");
    const original = readFileSync(manifestFile);
    const requests = fakeBucket();
    await expect(
      syncFastPath({ ...options(), stateFile: manifestFile }, frontend, env)
    ).rejects.toThrow("outside the checkout");
    expect(readFileSync(manifestFile)).toEqual(original);
    expect(requests).not.toHaveBeenCalled();
  });

  it.each([
    ["decreased games", [row(1, 5), row(2)]],
    ["lost characters", [row(1, 30)]],
    ["negative RP", [{ ...row(1), totalRP: -1 }]],
    ["invalid rank", [{ ...row(1), averageRank: NaN }]],
  ] as const)("breaks the circuit for %s before uploading", async (_reason, rows) => {
    write(input, { ...bundle(), stats: rows });
    const requests = fakeBucket();
    expect(await syncFastPath(options(), frontend, env)).toMatchObject({
      status: "circuit_broken",
    });
    expect(requests.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    expect(existsSync(stateFile)).toBe(false);
  });

  it("uses the previous remote totals and retains remote-only history across patch rollover", async () => {
    fakeBucket();
    write(input, bundle([row(1, 30), row(2, 30)]));
    const first = await syncFastPath(options(), frontend, env);
    write(input, bundle());
    const blocked = await syncFastPath(options(), frontend, env);
    expect(blocked).toMatchObject({
      status: "circuit_broken",
      reason: expect.stringContaining("60 -> 20"),
    });
    write(input, bundle([row(1, 50, "13.3")], "13.3"));
    const next = await syncFastPath({ ...options(), patch: "13.3" }, frontend, env);
    expect(next.status).toBe("published");
    expect(objects.get(next.version + "/stats/13.2.json")).toEqual(
      objects.get(first.version + "/stats/13.2.json")
    );
    expect(JSON.parse(objects.get(key)!.toString()).statsPatches).toEqual(["13.3", "13.2"]);
  });

  it.each(["asset", "pointer"])(
    "preserves the pointer and state on %s failure and allows retry",
    async (stage) => {
      fakeBucket();
      await syncFastPath(options(), frontend, env);
      const saved = readFileSync(stateFile);
      const previous = objects.get(key);
      write(input, bundle([row(1, 30), row(2, 30)]));
      const requests = fakeBucket((method, name) => {
        if (
          method === "POST" &&
          (stage === "asset" ? name.endsWith("/stats/13.2.json") : name === key)
        ) {
          return stage === "asset" ? 500 : 412;
        }
      });
      await expect(syncFastPath(options(), frontend, env)).rejects.toThrow(
        stage === "asset" ? "500" : "412"
      );
      if (stage === "asset")
        expect(
          requests.mock.calls.some(([url, init]) => init?.method === "POST" && url.endsWith(key))
        ).toBe(false);
      expect(objects.get(key)).toEqual(previous);
      expect(readFileSync(stateFile)).toEqual(saved);
      fakeBucket();
      expect(await syncFastPath(options(), frontend, env)).toMatchObject({
        status: "published",
        totalGames: 60,
      });
    }
  );

  it("prints a machine-readable gate failure and exits nonzero from the CLI", () => {
    writeFileSync(input, "{");
    const child = spawnSync(
      process.execPath,
      [
        "scripts/fast-path-sync.mjs",
        "--patch",
        patch,
        "--bundle",
        input,
        "--state-file",
        stateFile,
        "--dry-run",
      ],
      { encoding: "utf8" }
    );
    expect(child.status).toBe(1);
    expect(JSON.parse(child.stdout)).toMatchObject({ status: "circuit_broken" });
  });
});
