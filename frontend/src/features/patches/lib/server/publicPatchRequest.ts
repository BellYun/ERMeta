import { NextResponse } from "next/server";
import { isPublicStatsPatchVersion } from "@/features/patches/lib/publicPatchVersion";
import { NO_CACHE_HEADERS } from "@/shared/lib/cache";

export function getUnsupportedPatchResponse(patchVersion: string | null): NextResponse | null {
  if (patchVersion === null || isPublicStatsPatchVersion(patchVersion)) return null;

  return NextResponse.json(
    { error: "Unsupported patch version" },
    { status: 400, headers: NO_CACHE_HEADERS }
  );
}
