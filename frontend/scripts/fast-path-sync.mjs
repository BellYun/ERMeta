#!/usr/bin/env node
import { createHash, randomUUID } from "node:crypto";
import {
  constants,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { isSnapshotPointer } from "../src/features/season-recap/lib/seasonSnapshotManifest.mjs";
import { bundledSeasonSnapshot } from "./lib/bundled-season-snapshot.mjs";
import {
  patchManifest,
  snapshotFiles,
  snapshotVersion,
  validateBundle,
  writePatch,
} from "./merge-season-stats-patch.mjs";
import { pruneSnapshots, retainedVersions, snapshotStore } from "./supabase-snapshot-store.mjs";

const FRONTEND = fileURLToPath(new URL("../", import.meta.url));
const MANIFEST = "manifest.json";
const sha256 = (body) => createHash("sha256").update(body).digest("hex");
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

function readManifest(value) {
  if (!isSnapshotPointer(value)) throw new Error("Invalid season-stats manifest");
  return value;
}

async function previousManifest(store) {
  if (!store) return null;
  const response = await store.get(MANIFEST);
  return response ? readManifest(await response.json()) : null;
}

async function readAsset(store, version, file) {
  const response = await store.get(version + "/" + file);
  if (!response) throw new Error(`Missing snapshot ${version}/${file}`);
  return Buffer.from(await response.arrayBuffer());
}

function summarize(rows) {
  let totalGames = 0;
  const characters = new Set();
  for (const row of rows) {
    // ALL overlaps the three ranked tiers.
    if (row.tier === "ALL") continue;
    if (
      !Number.isSafeInteger(row.totalGames) ||
      row.totalGames <= 0 ||
      !Number.isSafeInteger(row.characterNum) ||
      row.characterNum <= 0
    )
      throw new Error("Invalid patch statistics");
    totalGames += row.totalGames;
    characters.add(row.characterNum);
  }
  if (!Number.isSafeInteger(totalGames) || !characters.size)
    throw new Error("Invalid ranked totals");
  return { totalGames, characterCount: characters.size };
}

export function checkQuality(stats, previous) {
  const last = Array.isArray(previous) ? summarize(previous) : previous;
  const next = summarize(stats);
  if (last !== null) {
    if (next.totalGames < last.totalGames)
      throw new Error(`totalGames decreased: ${last.totalGames} -> ${next.totalGames}`);
    if (next.characterCount < last.characterCount * 0.8) {
      throw new Error(`characterCount below 80%: ${last.characterCount} -> ${next.characterCount}`);
    }
  }
  return next;
}

// Wait for in-flight requests before cleaning up staging on failure.
async function forEachFile(files, visit) {
  const iterator = files[Symbol.iterator]();
  let failure;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (!failure) {
        const entry = iterator.next();
        if (entry.done) return;
        try {
          await visit(entry.value);
        } catch (error) {
          failure = error;
        }
      }
    })
  );
  if (failure) throw failure;
}

async function stageBase(output, snapshots, local, version, store) {
  const source = path.join(snapshots, version);
  if (existsSync(source)) {
    cpSync(source, output, {
      recursive: true,
      dereference: true,
      mode: constants.COPYFILE_FICLONE,
    });
    return;
  }
  // Another run (or PC) may have published patches absent from the checkout.
  // Use the immutable inventory to reuse matching local files and recover only the differences.
  const inventory = JSON.parse(await readAsset(store, version, "files.json"));
  if (!Array.isArray(inventory)) throw new Error("Invalid snapshot inventory");
  await forEachFile(inventory, async ([file, digest]) => {
    if (
      typeof file !== "string" ||
      !/^(?:[a-z0-9-]+\/)*[\d.a-z-]+\.json(?:\.gz)?$/.test(file) ||
      !/^[a-f0-9]{64}$/.test(digest)
    )
      throw new Error("Invalid snapshot inventory entry");
    const from = path.join(snapshots, local.version, file);
    const to = path.join(output, file);
    mkdirSync(path.dirname(to), { recursive: true });
    if (existsSync(from) && sha256(readFileSync(from)) === digest) {
      copyFileSync(from, to, constants.COPYFILE_FICLONE);
    } else {
      const bytes = await readAsset(store, version, file);
      if (sha256(bytes) !== digest) throw new Error("Snapshot checksum mismatch: " + file);
      writeFileSync(to, bytes);
    }
  });
  if (snapshotVersion(output) !== version) throw new Error("Incomplete remote snapshot inventory");
}

function resolveStateFile(file, input, frontend) {
  // Resolve symlinks in existing ancestors before creating any directories.
  function physicalPath(name) {
    if (existsSync(name)) return realpathSync(name);
    const parent = path.dirname(name);
    if (parent === name) throw new Error("State file drive does not exist: " + name);
    return path.join(physicalPath(parent), path.basename(name));
  }
  const state = physicalPath(path.resolve(file));
  const relative = path.relative(realpathSync(path.resolve(frontend, "..")), state);
  if (
    !(relative.startsWith(".." + path.sep) || relative === ".." || path.isAbsolute(relative)) ||
    (existsSync(input) && state === realpathSync(input))
  )
    throw new Error("Use a state file outside the checkout and separate from the input bundle");
  return state;
}

function saveState(stateFile, value) {
  mkdirSync(path.dirname(stateFile), { recursive: true });
  const temporary = stateFile + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temporary, JSON.stringify(value) + "\n", { flag: "wx" });
    renameSync(temporary, stateFile);
  } finally {
    rmSync(temporary, { force: true });
  }
}

export async function syncFastPath(options, frontend = FRONTEND, env = process.env) {
  const { patch, dryRun } = options;
  if (typeof patch !== "string" || !/^\d+\.\d+$/.test(patch))
    throw new Error("Expected --patch <major.minor>");
  const minutes = options.minIntervalMinutes ?? 170;
  const minInterval = Number(minutes);
  const keep = Number(options.keepSnapshots ?? 3);
  if (!String(minutes).trim() || !Number.isFinite(minInterval) || minInterval < 0) {
    throw new Error("Expected --min-interval-minutes to be a nonnegative number");
  }
  if (!Number.isSafeInteger(keep) || keep < 1) {
    throw new Error("Expected --keep-snapshots to be a positive integer");
  }
  const bundleFile =
    options.bundle ?? path.join(frontend, "public/data", patch, "character-season-bundle.json");
  const requestedState = options.stateFile ?? path.join(tmpdir(), "erwagg-fast-path-state.json");
  const stateFile = dryRun
    ? path.resolve(requestedState)
    : resolveStateFile(requestedState, bundleFile, frontend);
  const store = snapshotStore(env);

  // Serialize the collector's pointer update and GC, even with different state-file arguments.
  const lock =
    !dryRun &&
    store?.canPublish &&
    path.join(tmpdir(), "erwagg-publish-" + sha256(store.publicBase) + ".lock");
  if (lock) writeFileSync(lock, String(process.pid), { flag: "wx" });
  try {
    const state = existsSync(stateFile) ? readJson(stateFile) : null;
    const sameStore = !state?.publicBase || !store || state.publicBase === store.publicBase;
    if (!options.force && sameStore && Date.now() - state?.lastUploadedAt < minInterval * 60_000) {
      return { status: "cooldown", patch, lastUploadedAt: state.lastUploadedAt };
    }
    const input = readFileSync(bundleFile);
    const lastInputHash = sha256(input);
    if (
      !options.force &&
      sameStore &&
      state?.lastInputHash === lastInputHash &&
      (!state.patch || state.patch === patch)
    ) {
      return { status: "skipped", patch, lastInputHash };
    }
    if (!dryRun && !store?.canPublish) {
      throw new Error("Publishing requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
    }
    return await stageAndPublish({
      frontend,
      store,
      patch,
      input,
      lastInputHash,
      keep,
      dryRun,
      stateFile,
    });
  } finally {
    if (lock) rmSync(lock, { force: true });
  }
}

async function stageAndPublish({
  frontend,
  store,
  patch,
  input,
  lastInputHash,
  keep,
  dryRun,
  stateFile,
}) {
  let bundle;
  try {
    bundle = JSON.parse(input);
    validateBundle(bundle, patch, { nonnegative: true });
  } catch (error) {
    return { status: "circuit_broken", patch, reason: error.message };
  }

  const published = await previousManifest(store);
  const snapshots = path.join(frontend, "public/data/season-stats");
  const manifest = readManifest(readJson(path.join(frontend, "src/data/season-stats-snapshot.json")));
  const local = bundledSeasonSnapshot(snapshots, manifest, published ? null : patch);
  const previous = published ?? local;
  const statsFile = "stats/" + patch + ".json";
  const staged = mkdtempSync(path.join(tmpdir(), "erwagg-fast-path-"));
  try {
    const root = path.join(staged, "season-stats");
    const output = path.join(root, "snapshot");
    // Replacing the same patch can start from the same bundled base on each hourly run.
    const priorBase = previous.fastPath?.baseVersion;
    const reuseBase =
      previous.fastPath?.patch === patch &&
      typeof priorBase === "string" &&
      /^[0-9a-f]{16}$/.test(priorBase) &&
      existsSync(path.join(snapshots, priorBase));
    const baseVersion = reuseBase ? priorBase : previous.version;
    await stageBase(output, snapshots, local, baseVersion, store);
    writePatch(output, patch, bundle);
    const version = snapshotVersion(output);
    const destination = path.join(root, version);
    renameSync(output, destination);
    const inventory = Array.from(snapshotFiles(destination), (file) => [
      file,
      sha256(readFileSync(path.join(destination, file))),
    ]);
    writeFileSync(path.join(destination, "files.json"), JSON.stringify(inventory));
    let baseline = null;
    if (previous.statsPatches.includes(patch)) {
      const summary = published?.fastPath;
      if (
        summary?.patch === patch &&
        Number.isSafeInteger(summary.totalGames) &&
        summary.totalGames > 0 &&
        Number.isSafeInteger(summary.characterCount) &&
        summary.characterCount > 0
      ) {
        baseline = summary;
      } else {
        const rows = published
          ? JSON.parse(await readAsset(store, previous.version, statsFile))
          : readJson(path.join(snapshots, local.version, statsFile));
        baseline = summarize(rows);
      }
    }
    let totals;
    try {
      totals = checkQuality(readJson(path.join(destination, statsFile)), baseline);
    } catch (error) {
      return { status: "circuit_broken", patch, reason: error.message };
    }
    const retained = retainedVersions(version, published, keep);
    const manifest = {
      ...patchManifest(previous, patch, version),
      fastPath: { patch, baseVersion, ...totals, retainedVersions: retained },
    };
    const manifestFile = path.join(root, MANIFEST);
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
    const report = { patch, version, ...totals, files: inventory.length + 1, lastInputHash };
    if (dryRun) return { status: "dry_run", ...report };

    await forEachFile(snapshotFiles(destination), async (file) => {
      await store.put(version + "/" + file, readFileSync(path.join(destination, file)), 31536000);
    });
    await store.put(MANIFEST, readFileSync(manifestFile), 10800);
    try {
      await pruneSnapshots(store, retained, keep);
    } catch (error) {
      throw new Error(`Published ${version}, retention failed: ${error.message}`);
    }
    saveState(stateFile, {
      lastInputHash,
      patch,
      version,
      publicBase: store.publicBase,
      lastUploadedAt: Date.now(),
    });
    return { status: "published", ...report };
  } finally {
    rmSync(staged, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const { values } = parseArgs({
      options: {
        patch: { type: "string" },
        bundle: { type: "string" },
        "state-file": { type: "string" },
        "min-interval-minutes": { type: "string" },
        "keep-snapshots": { type: "string" },
        "dry-run": { type: "boolean" },
        force: { type: "boolean" },
      },
    });
    const report = await syncFastPath({
      ...values,
      stateFile: values["state-file"],
      minIntervalMinutes: values["min-interval-minutes"],
      keepSnapshots: values["keep-snapshots"],
      dryRun: values["dry-run"],
    });
    process.stdout.write(JSON.stringify(report) + "\n");
    if (report.status === "circuit_broken") process.exitCode = 1;
  } catch (error) {
    process.stdout.write(JSON.stringify({ status: "error", reason: error.message }) + "\n");
    process.exitCode = 1;
  }
}
