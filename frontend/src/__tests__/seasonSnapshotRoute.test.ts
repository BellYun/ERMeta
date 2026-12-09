import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/season-snapshot/[...path]/route";

const storage = "https://snapshots.example/bucket";
const project = "https://project.example";
const hash = "abcdef0123456789";
const mockFetch = vi.fn<typeof fetch>();

function get(...path: string[]) {
  return GET(new Request("https://app.example/api/season-snapshot/" + path.join("/")), {
    params: Promise.resolve({ path }),
  });
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", storage + "///");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", project + "/");
  vi.stubEnv("SUPABASE_SEASON_SNAPSHOT_BUCKET", "");
  vi.stubGlobal("fetch", mockFetch.mockReset());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("season snapshot CDN proxy", () => {
  it("serves the manifest from the explicit base with separate browser and CDN lifetimes", async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ version: hash }));
    const response = await get("manifest.json");
    expect(mockFetch.mock.calls[0][0]).toBe(storage + "/manifest.json");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=60, s-maxage=10800, stale-while-revalidate=10800"
    );
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual({ version: hash });
  });

  it.each([
    ["", "season-stats"],
    ["custom-bucket", "custom-bucket"],
  ])("uses the project URL and bucket %j for versioned JSON", async (configured, bucket) => {
    vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", "");
    vi.stubEnv("SUPABASE_SEASON_SNAPSHOT_BUCKET", configured);
    mockFetch.mockResolvedValueOnce(Response.json([1]));
    const response = await get(hash, "stats", "13.2.json");
    expect(mockFetch.mock.calls[0][0]).toBe(
      project + "/storage/v1/object/public/" + bucket + "/" + hash + "/stats/13.2.json"
    );
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=31536000, s-maxage=31536000, immutable"
    );
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual([1]);
  });

  it("streams the compressed bytes as an immutable gzip file", async () => {
    const bytes = new Uint8Array(gzipSync('{"rows":[]}'));
    mockFetch.mockResolvedValueOnce(new Response(bytes));
    const response = await get(hash, "cores", "1.json.gz");
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=31536000, s-maxage=31536000, immutable"
    );
    expect(response.headers.get("content-type")).toBe("application/gzip");
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });

  it.each([
    { path: [] },
    { path: ["stats.json"] },
    { path: ["manifest.json", "extra"] },
    { path: [hash] },
    { path: ["abcdef", "file"] },
    { path: ["g".repeat(16), "file"] },
    { path: [hash, ""] },
    { path: [hash, "."] },
    { path: [hash, "..", "manifest.json"] },
    { path: [hash, "a..b"] },
    { path: [hash, "dir/file"] },
    { path: [hash, "dir\\file"] },
    { path: [hash, "%2e%2e"] },
    { path: [hash, "stats.json?other"] },
  ])("rejects $path before contacting Storage", async ({ path }) => {
    const response = await get(...path);
    expect(response.status).toBe(404);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns 404 without fetching when no origin is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect((await get("manifest.json")).status).toBe(404);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it.each([
    [404, {}, 404],
    [400, { code: "NoSuchKey" }, 404],
    [400, { statusCode: "404", message: "Object not found" }, 404],
    [400, { message: "Invalid request" }, 502],
    [403, {}, 502],
    [503, {}, 502],
  ] as const)("maps upstream HTTP %i (%j) to an uncached %i", async (status, body, expected) => {
    mockFetch.mockResolvedValueOnce(Response.json(body, { status }));
    const response = await get(hash, "stats.json");
    expect(response.status).toBe(expected);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns an uncached 502 on a network failure", async () => {
    mockFetch.mockRejectedValueOnce(new TypeError("offline"));
    const response = await get("manifest.json");
    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
