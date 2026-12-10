import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const profiles = [
  [1, 16],
  [1, 18],
  [2, 9],
  [2, 10],
  [6, 7],
  [6, 8],
  [8, 22],
  [9, 10],
  [15, 5],
  [45, 4],
  [47, 4],
  [92, 7],
];

function stats(patch) {
  const minor = Number(patch.split(".")[1]);
  return profiles.map(([characterNum, bestWeapon], i) => ({
    characterNum,
    bestWeapon,
    tier: "DIAMOND",
    totalGames: 200 + 10 * i,
    totalWins: 10 + (((i + 1) * minor) % 17),
    totalTop3: 65 + i + minor,
    totalRP: (200 + 10 * i) * (48 + ((i * minor) % 9)),
  }));
}

// Equipment and trait rows have five code slots followed by the number of games.
const builds = {
  "equipment/12.3-1": [
    ["DIAMOND", 18, 103501, 202505, 204507, 0, 0, 3],
    ["METEORITE", 18, 103505, 202505, 0, 0, 0, 2],
    ["MITHRIL", 18, 103505, 0, 0, 0, 0, 5],
    ["DIAMOND", 16, 102504, 0, 0, 0, 0, 20],
    ["IN1000", 18, 103501, 0, 0, 0, 0, 50],
  ],
  "equipment/12.6-1": [["DIAMOND", 18, 103501, 203511, 202505, 0, 0, 5]],
  "equipment/12.7-1": [["DIAMOND", 18, 103501, 202505, 0, 0, 0, 5]],
  "equipment/13.2-8": [
    ["DIAMOND", 22, 121501, 202510, 0, 0, 0, 3],
    ["MITHRIL", 22, 121501, 0, 0, 0, 0, 1],
  ],
  "equipment/13.2-92": [
    ["DIAMOND", 7, 114405, 0, 0, 0, 0, 4],
    ["METEORITE", 7, 114501, 202510, 0, 0, 0, 1],
  ],
  "traits/13.2-1": [
    ["DIAMOND", 16, 7000401, 7010901, 7011401, 7110101, 7110201, 3],
    ["MITHRIL", 16, 7000401, 0, 0, 7110101, 0, 1],
  ],
  "traits/13.2-15": [["DIAMOND", 5, 7010701, 0, 0, 0, 0, 3]],
  "traits/13.2-27": [
    ["DIAMOND", 16, 7010701, 0, 0, 0, 0, 2],
    ["DIAMOND", 9, 7000401, 0, 0, 0, 0, 3],
  ],
  "traits/12.2-27": [
    ["DIAMOND", 16, 7100201, 0, 0, 0, 0, 2],
    ["MITHRIL", 9, 7100201, 0, 0, 0, 0, 3],
    ["DIAMOND", 9, 7000401, 0, 0, 0, 0, 5],
  ],
  "traits/12.7-1": [
    ["DIAMOND", 16, 7011401, 0, 0, 0, 0, 4],
    ["DIAMOND", 16, 7010701, 0, 0, 0, 0, 1],
  ],
  "skills/12.7-1": {
    tactical: [
      ["DIAMOND", 16, 160, 1],
      ["DIAMOND", 16, 30, 4],
    ],
  },
  "skills/13.2-1": {
    tactical: [
      ["DIAMOND", 16, 30, 3],
      ["MITHRIL", 16, 160, 1],
    ],
  },
  "skills/13.2-8": {
    tactical: [
      ["DIAMOND", 22, 160, 2],
      ["DIAMOND", 22, 30, 3],
    ],
  },
  "skills/13.2-27": {
    tactical: [
      ["DIAMOND", 16, 160, 2],
      ["MITHRIL", 9, 30, 3],
    ],
  },
};

export function forecastSnapshotFs({ readFileSync, existsSync }) {
  const root = fileURLToPath(new URL("../../../../../public/data/season-stats/", import.meta.url));
  const manifest = new URL("../../../../data/season-stats-snapshot.json", import.meta.url);
  const { version, statsPatches } = JSON.parse(readFileSync(manifest, "utf8"));
  const files = new Map();
  for (const patch of statsPatches) {
    files.set(
      join(root, version, "stats", patch + ".json"),
      Buffer.from(JSON.stringify(stats(patch)))
    );
  }
  for (const [key, rows] of Object.entries(builds)) {
    files.set(join(root, version, "builds", key + ".json.gz"), gzipSync(JSON.stringify(rows)));
  }
  const isSnapshot = (path) => typeof path === "string" && path.startsWith(root);
  return {
    existsSync(path) {
      if (!isSnapshot(path)) return existsSync(path);
      return path === join(root, version) || files.has(path);
    },
    readFileSync(path, ...args) {
      if (!isSnapshot(path)) return readFileSync(path, ...args);
      const bytes = files.get(path);
      if (!bytes) throw new Error(`Unexpected forecast fixture read: ${path}`);
      return args[0] ? bytes.toString(args[0]) : bytes;
    },
  };
}
