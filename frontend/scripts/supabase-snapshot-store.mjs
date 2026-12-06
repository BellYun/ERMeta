import { randomUUID } from "node:crypto";

// The bucket root holds one pointer and content-addressed snapshot directories.
const HASH = /^[0-9a-f]{16}$/;
const PAGE_SIZE = 1000;
const encodePath = (key) => key.split("/").map(encodeURIComponent).join("/");

export function snapshotStore(env) {
  const project = env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const bucket = encodeURIComponent(env.SUPABASE_SEASON_SNAPSHOT_BUCKET || "season-stats");
  const token = env.SUPABASE_SERVICE_ROLE_KEY;
  const object = project && project + "/storage/v1/object";
  const publicBase = object
    ? object + "/public/" + bucket
    : env.NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL?.trim().replace(/\/+$/, "");
  if (!publicBase) return null;
  const authenticated = Boolean(object && token);
  const headers = authenticated ? { apikey: token, authorization: "Bearer " + token } : {};

  async function request(method, url, body, metadata = {}) {
    const response = await fetch(url, {
      method,
      headers: { ...headers, ...metadata },
      body,
      signal: AbortSignal.timeout(60_000),
      redirect: "error",
    });
    if (response.ok) return response;
    // Some Storage deployments return HTTP 400 for a missing object.
    const detail = await response.json().catch(() => null);
    if (
      method === "GET" &&
      (response.status === 404 ||
        (response.status === 400 &&
          (detail?.code === "NoSuchKey" || detail?.message === "Object not found")))
    )
      return null;
    throw new Error(`Storage ${method} ${new URL(url).pathname}: HTTP ${response.status}`);
  }
  const origin = object + "/" + bucket;
  const json = { "content-type": "application/json" };
  return {
    publicBase,
    canPublish: authenticated,
    get(key) {
      const url = (authenticated ? origin : publicBase) + "/" + encodePath(key);
      // A collector must compare against the latest pointer, including retries inside its CDN TTL.
      return request("GET", key === "manifest.json" ? url + "?publishCheck=" + randomUUID() : url);
    },
    async put(key, bytes, seconds) {
      const response = await request("POST", origin + "/" + encodePath(key), bytes, {
        "x-upsert": "true",
        "cache-control": "max-age=" + seconds,
        "content-type": key.endsWith(".gz") ? "application/gzip" : "application/json",
      });
      await response.arrayBuffer();
    },
    async list(prefix) {
      const entries = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const response = await request(
          "POST",
          object + "/list/" + bucket,
          JSON.stringify({
            prefix,
            offset,
            limit: PAGE_SIZE,
            sortBy: { column: "name", order: "asc" },
          }),
          json
        );
        const page = await response.json();
        if (!Array.isArray(page)) throw new Error("Invalid Storage listing for " + prefix);
        entries.push(...page);
        if (page.length < PAGE_SIZE) return entries;
      }
    },
    async remove(keys) {
      for (let i = 0; i < keys.length; i += PAGE_SIZE) {
        const response = await request(
          "DELETE",
          origin,
          JSON.stringify({
            prefixes: keys.slice(i, i + PAGE_SIZE),
          }),
          json
        );
        await response.arrayBuffer();
      }
    },
  };
}

// Storage's virtual folders have no timestamps. The pointer records publication order.
export function retainedVersions(version, previous, keep) {
  const history = [version, previous?.version, ...(previous?.fastPath?.retainedVersions ?? [])];
  return [
    ...new Set(history.filter((entry) => typeof entry === "string" && HASH.test(entry))),
  ].slice(0, keep);
}

export async function pruneSnapshots(store, retained, keep) {
  const entries = await store.list("");
  const folders = entries.filter(({ name, id }) => id === null && HASH.test(name));
  const candidates = folders.filter(({ name }) => !retained.includes(name));
  const overflow = folders.length - keep;
  if (overflow <= 0) return;
  if (candidates.length > overflow) {
    // Older pointers may predate retainedVersions. Rank unrecorded folders by an actual
    // object's update time because Supabase returns null timestamps for virtual folders.
    for (const folder of candidates) {
      const files = await store.list(folder.name);
      folder.updatedAt = Math.max(0, ...files.map((file) => Date.parse(file.updated_at) || 0));
    }
    candidates.sort((a, b) => a.updatedAt - b.updatedAt);
  }
  async function removeFolder(prefix) {
    const files = [];
    for (const { name, id } of await store.list(prefix)) {
      if (!name || name === "." || name === ".." || /[/\\]/.test(name)) {
        throw new Error("Invalid Storage object name");
      }
      const key = prefix + "/" + name;
      if (id === null) await removeFolder(key);
      else files.push(key);
    }
    await store.remove(files);
  }
  for (const { name } of candidates.slice(0, overflow)) await removeFolder(name);
}
