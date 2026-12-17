import { withSentryConfig } from "@sentry/nextjs";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { bundledSeasonSnapshot } from "./scripts/lib/bundled-season-snapshot.mjs";
import seasonStatsSnapshot from "./src/data/season-stats-snapshot.json";
import { CHARACTER_LAB_PATCH } from "./src/features/character/lib/characterAnalysisData";
import { isPublicPatchVersion } from "./src/features/patches/lib/publicPatchVersion";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
const IMMUTABLE_ASSET_CACHE_CONTROL = "public, max-age=31536000, immutable";
const SEASON_SNAPSHOT_DIR = "./public/data/season-stats";
const bundled = bundledSeasonSnapshot(SEASON_SNAPSHOT_DIR, seasonStatsSnapshot);
const ACTIVE_SEASON_SNAPSHOT_DIR = `${SEASON_SNAPSHOT_DIR}/${bundled.version}`;
const CHARACTER_LAB_SHARDS = `./public/data/${CHARACTER_LAB_PATCH}/character-lab/*.json.gz`;
const STAT_SNAPSHOT_FILES = [`${ACTIVE_SEASON_SNAPSHOT_DIR}/stats/*.json`];

function parseCsvEnv(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function getFrozenPatchAnalysisRewrites() {
  const origin = process.env.PATCH_ANALYSIS_FROZEN_ORIGIN?.replace(/\/$/, "");
  const versions = parseCsvEnv(process.env.PATCH_ANALYSIS_FROZEN_VERSIONS).filter(
    isPublicPatchVersion
  );
  if (!origin || versions.length === 0) return [];

  return versions.flatMap((version) => [
    {
      source: `/patch-analysis/${version}`,
      destination: `${origin}/patch-analysis/${version}`,
    },
    {
      source: `/:locale(ko|en|ja)/patch-analysis/${version}`,
      destination: `${origin}/:locale/patch-analysis/${version}`,
    },
  ]);
}

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_BUNDLED_SEASON_SNAPSHOT: JSON.stringify({
      version: bundled.version,
      statsPatches: bundled.statsPatches,
    }),
  },
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts"],
  },
  outputFileTracingIncludes: {
    "/\\[locale\\]": STAT_SNAPSHOT_FILES,
    "/character/\\[code\\]": [...STAT_SNAPSHOT_FILES, CHARACTER_LAB_SHARDS],
    "/\\[locale\\]/character/\\[code\\]": [...STAT_SNAPSHOT_FILES, CHARACTER_LAB_SHARDS],
    "/\\[locale\\]/rankings": STAT_SNAPSHOT_FILES,
    "/performance-lab/home-filter": STAT_SNAPSHOT_FILES,
    "/api/{builds/traits,character,meta}/**": STAT_SNAPSHOT_FILES,
    "/api/og/synergy": [`${ACTIVE_SEASON_SNAPSHOT_DIR}/og.json.gz`],
  },
  outputFileTracingExcludes: {
    // Keep inactive snapshots available as static assets without packaging them in functions.
    "/**": [`${SEASON_SNAPSHOT_DIR}/!(${bundled.version})/**`],
  },
  async headers() {
    return [
      {
        source: "/data/season-stats/:version/:path*",
        headers: [{ key: "Cache-Control", value: IMMUTABLE_ASSET_CACHE_CONTROL }],
      },
      {
        source: "/data/:snapshot(trio-builder|trio-detail-pairs|trio-cores)/:version/:bucket",
        headers: [
          {
            key: "Cache-Control",
            value: IMMUTABLE_ASSET_CACHE_CONTROL,
          },
        ],
      },
      {
        source: "/data/composition-affinity/:version.json.gz",
        headers: [{ key: "Cache-Control", value: IMMUTABLE_ASSET_CACHE_CONTROL }],
      },
      {
        source: "/l10n/chunks/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: IMMUTABLE_ASSET_CACHE_CONTROL,
          },
        ],
      },
      {
        source: "/characters/mini/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: IMMUTABLE_ASSET_CACHE_CONTROL,
          },
        ],
      },
      {
        source: "/CharactER/:character/03.%20skill%20Icon/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: IMMUTABLE_ASSET_CACHE_CONTROL,
          },
        ],
      },
      {
        source: "/sprites/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: IMMUTABLE_ASSET_CACHE_CONTROL,
          },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: getFrozenPatchAnalysisRewrites(),
    };
  },
  async redirects() {
    return [
      {
        source: "/character-analysis",
        destination: "/character/1",
        permanent: true,
      },
      {
        source: "/character-test",
        destination: "/character/1",
        permanent: false,
      },
      {
        source: "/lab",
        destination: "/composition-lab",
        permanent: true,
      },
      {
        source: "/lab/:role",
        destination: "/composition-lab",
        permanent: true,
      },
      {
        source: "/landing",
        destination: "/",
        permanent: true,
      },
    ];
  },
};

export default withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  disableLogger: true,
});
