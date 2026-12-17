import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Verify the effective TTL after a production build, including nested caches.
const manifest = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
const routes = Object.entries(manifest.routes).filter(([route]) =>
  /^\/(?:[^/]+\/)?character\/\d+$/.test(route)
);
assert(
  routes.some(([route]) => route.startsWith("/character/")),
  "Missing default character routes"
);
assert(
  routes.some(([route]) => /^\/[^/]+\/character\//.test(route)),
  "Missing localized character routes"
);
for (const [route, config] of routes) {
  const expectedTtl = route.startsWith("/character/") ? false : 10800;
  assert.equal(config.initialRevalidateSeconds, expectedTtl, `${route}: unexpected effective TTL`);
}
console.log(`Verified cache lifetimes for ${routes.length} character routes.`);
