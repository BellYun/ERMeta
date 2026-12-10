import { NextRequest, NextResponse } from "next/server";
import { verifyDesktopSessionToken } from "@/shared/lib/auth/desktopAuthToken";
import { isDesktopAuthEnabled } from "@/shared/lib/auth/featureFlags";

export const dynamic = "force-dynamic";

function getBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }

  return new URL(request.url).searchParams.get("token");
}

export async function GET(request: NextRequest) {
  if (!isDesktopAuthEnabled()) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const token = getBearerToken(request);
  if (!token) {
    return NextResponse.json({ ok: false, error: "missing_token" }, { status: 401 });
  }

  const payload = verifyDesktopSessionToken(token);
  if (!payload) {
    return NextResponse.json({ ok: false, error: "invalid_token" }, { status: 401 });
  }

  return NextResponse.json({
    ok: true,
    user: {
      steamId: payload.steamId,
      personaName: payload.personaName,
    },
    expiresAt: payload.exp,
  });
}
