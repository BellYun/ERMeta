import { NextRequest, NextResponse } from "next/server";
import { getStatsPatchVersions } from "@/data/patch-notes";
import {
  getCachedCharacterStats,
  type CharacterStatsResponse,
} from "@/features/character/lib/characterStats";
import { DEFAULT_CHARACTER_ANALYSIS_TIER } from "@/features/character/lib/characterTier";
import { getPatches } from "@/features/patches/lib/getPatches";
import { getCacheHeaders, SERVER_ERROR_HEADERS, withCacheObservability } from "@/shared/lib/cache";

interface CharacterStatsHistoryResponse {
  characterCode: number;
  tier: string;
  patches: string[];
  stats: Array<CharacterStatsResponse | null>;
}

function parseRequestedPatches(raw: string | null, defaultPatches: string[]): string[] {
  const allowed = new Set(getStatsPatchVersions());
  if (!raw) return defaultPatches;

  const requested = Array.from(
    new Set(
      raw
        .split(",")
        .map((patch) => patch.trim())
        .filter((patch) => allowed.has(patch))
    )
  );

  return requested.length > 0 ? requested : defaultPatches;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ characterCode: string }> }
) {
  const { characterCode: characterCodeStr } = await params;
  const characterCode = Number(characterCodeStr);

  if (!characterCode || isNaN(characterCode)) {
    return NextResponse.json({ error: "Invalid characterCode" }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const tier = searchParams.get("tier") ?? DEFAULT_CHARACTER_ANALYSIS_TIER;
  const patches = parseRequestedPatches(searchParams.get("patchVersions"), await getPatches());

  try {
    const t0 = Date.now();
    const stats = await Promise.all(
      patches.map((patchVersion) => getCachedCharacterStats(characterCode, patchVersion, tier))
    );
    const latencyMs = Date.now() - t0;

    return NextResponse.json(
      {
        characterCode,
        tier,
        patches,
        stats,
      } satisfies CharacterStatsHistoryResponse,
      {
        headers: withCacheObservability(getCacheHeaders("character-stats"), latencyMs),
      }
    );
  } catch (err) {
    console.error("[character/stats-history] request failed:", err);
    return NextResponse.json(
      { error: "temporary_unavailable" },
      { status: 500, headers: SERVER_ERROR_HEADERS }
    );
  }
}
