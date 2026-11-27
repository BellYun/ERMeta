import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";

const frontend = fileURLToPath(new URL("../", import.meta.url));
const legacyDirectory = join(frontend, "public/data/season-stats/795a37f70283c759/cores");
const outputRoot = join(frontend, "public/data/trio-cores");
const manifestPath = join(frontend, "src/data/trio-cores-snapshot.json");
const patches = ["12.1", "12.2", "12.3"];
const shardCount = 512;

// Match the canonical key and hash used by trioCoreSnapshot.ts.
function shardFor(trioKey) {
  const members = trioKey.split("|").map((member) => member.split(":").map(Number));
  assert(
    members.length === 3 &&
      members.every(
        ([character, weapon], index) =>
          Number.isSafeInteger(character) && character > 0 &&
          Number.isSafeInteger(weapon) && weapon > 0 &&
          (index === 0 || members[index - 1][0] < character)
      ) &&
      members.map((member) => member.join(":")).join("|") === trioKey,
    `Invalid trio key: ${trioKey}`
  );
  let shard = 0;
  for (const [character, weapon] of members) {
    shard = (shard * 31 + character) % shardCount;
    shard = (shard * 31 + weapon) % shardCount;
  }
  return shard;
}

function mergeRows(previousRows, patchRows) {
  const byTraits = new Map();
  for (const row of [...previousRows, ...patchRows]) {
    const [c1, c2, c3, games, wins, rp, rank] = row;
    const key = [c1, c2, c3].join(":");
    const existing = byTraits.get(key);
    if (existing) {
      existing[3] += games;
      existing[4] += wins;
      existing[5] += rp;
      existing[6] += rank;
    } else {
      byTraits.set(key, [...row]);
    }
  }
  return [...byTraits.values()].sort((left, right) => right[3] - left[3]);
}

const patchShards = Array.from({ length: shardCount }, () => new Map());
for (const patch of patches) {
  const source = await readFile(join(frontend, `public/data/${patch}/trio-cores.json`), "utf8");
  for (const [trioKey, rows] of Object.entries(JSON.parse(source))) {
    assert(
      Array.isArray(rows) && rows.length > 0 &&
        rows.every(
          (row) => Array.isArray(row) && row.length === 7 &&
            row.slice(0, 3).every((core) => core === null || Number.isSafeInteger(core)) &&
            row.slice(3).every(Number.isFinite)
        ),
      `Invalid trait breakdown: ${patch}/${trioKey}`
    );
    const shard = patchShards[shardFor(trioKey)];
    shard.set(trioKey, mergeRows(shard.get(trioKey) ?? [], rows));
  }
}

const digest = createHash("sha256");
let trioCount = 0;
await mkdir(outputRoot, { recursive: true });
const staging = await mkdtemp(join(outputRoot, ".build-"));
const stagedManifest = `${manifestPath}.${randomUUID()}.tmp`;
try {
  for (let shard = 0; shard < shardCount; shard++) {
    const name = `${shard}.json.gz`;
    const legacy = JSON.parse(gunzipSync(await readFile(join(legacyDirectory, name))));
    for (const [trioKey, rows] of patchShards[shard]) {
      const groups = legacy[trioKey];
      legacy[trioKey] = groups
        ? groups.map(([pairMask, previousRows]) => [pairMask, mergeRows(previousRows, rows)])
        : [[7, rows]];
    }
    trioCount += Object.keys(legacy).length;
    const json = JSON.stringify(legacy);
    digest.update(name).update("\0").update(json);
    await writeFile(join(staging, name), gzipSync(json));
  }

  const version = digest.digest("hex").slice(0, 16);
  const destination = join(outputRoot, version);
  const manifest = { version, shardCount, trioCount };
  await writeFile(stagedManifest, JSON.stringify(manifest, null, 2) + "\n");
  try {
    await rename(staging, destination);
  } catch (error) {
    if (error.code !== "EEXIST" && error.code !== "ENOTEMPTY") throw error;
    for (let shard = 0; shard < shardCount; shard++) {
      const name = `${shard}.json.gz`;
      const existing = gunzipSync(await readFile(join(destination, name)));
      const expected = gunzipSync(await readFile(join(staging, name)));
      assert(existing.equals(expected), `Version collision or changed shard: ${version}/${name}`);
    }
  }
  await rename(stagedManifest, manifestPath);
  process.stdout.write(`${JSON.stringify(manifest)}\n`);
} finally {
  await rm(staging, { recursive: true, force: true });
  await rm(stagedManifest, { force: true });
}
