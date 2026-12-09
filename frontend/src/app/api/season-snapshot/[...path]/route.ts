export const preferredRegion = "icn1";

const MANIFEST_CACHE = "public, max-age=60, s-maxage=10800, stale-while-revalidate=10800";
const IMMUTABLE_CACHE = "public, max-age=31536000, s-maxage=31536000, immutable";

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function storageBase() {
  const base = process.env.NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL?.trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\/+$/, "");
  if (base) {
    const normalized = base.toLowerCase();
    if (normalized === "off" || normalized === "false" || normalized === "local") return undefined;
    if (isHttpUrl(base)) return base;
  }

  const project = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\/+$/, "");
  if (!project || !isHttpUrl(project)) return undefined;

  const bucket =
    process.env.NEXT_PUBLIC_SUPABASE_SEASON_SNAPSHOT_BUCKET?.trim() ||
    process.env.SUPABASE_SEASON_SNAPSHOT_BUCKET?.trim() ||
    "season-stats";
  return project + "/storage/v1/object/public/" + encodeURIComponent(bucket);
}

function isVersionedPath([hash, ...segments]: string[]) {
  return (
    /^[0-9a-f]{16}$/i.test(hash) &&
    segments.length > 0 &&
    segments.every(
      (segment) => /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(segment) && !segment.includes("..")
    )
  );
}

function errorResponse(status: 404 | 502, reason?: string) {
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (reason) headers["x-snapshot-reason"] = reason;
  return new Response(null, { status, headers });
}

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const isManifest = path.length === 1 && path[0] === "manifest.json";
  if (!isManifest && !isVersionedPath(path)) return errorResponse(404);

  const base = storageBase()?.replace(/^["']|["']$/g, "");
  if (!base) return errorResponse(404);

  const key = path.join("/");
  const controller = new AbortController();
  const abort = () => controller.abort(request.signal.reason);
  const timer = setTimeout(() => controller.abort(), 10_000);
  if (request.signal.aborted) {
    clearTimeout(timer);
    return errorResponse(502, "aborted");
  }
  request.signal.addEventListener("abort", abort, { once: true });

  try {
    const upstream = await fetch(base + "/" + key, {
      ...(isManifest ? { cache: "no-store" } : {}),
      signal: controller.signal,
    });
    if (upstream.status === 404) return errorResponse(404);
    // Supabase Storage can report a missing object inside an HTTP 400 response.
    if (upstream.status === 400) {
      const detail = await upstream.json().catch(() => null);
      if (
        detail?.code === "NoSuchKey" ||
        detail?.message === "Object not found" ||
        String(detail?.statusCode) === "404"
      ) {
        return errorResponse(404);
      }
    }
    if (upstream.status !== 200) {
      const reason = `upstream_${upstream.status}`;
      console.error("[season-snapshot] upstream error:", reason, key);
      return errorResponse(502, reason);
    }

    return new Response(upstream.body, {
      headers: {
        "Cache-Control": isManifest ? MANIFEST_CACHE : IMMUTABLE_CACHE,
        "Content-Type": key.endsWith(".gz") ? "application/gzip" : "application/json",
      },
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "UnknownError";
    const cause = error instanceof Error ? (error as Error & { cause?: { code?: string } }).cause : undefined;
    const code = cause?.code ? `_${cause.code}` : "";
    const reason = `fetch_${name}${code}`.replace(/[^a-zA-Z0-9_.-]/g, "");
    console.error("[season-snapshot] fetch failed:", reason, key, error);
    return errorResponse(502, reason);
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", abort);
  }
}
