import { useSyncExternalStore } from "react";
import {
  type CharacterAnalysisTier,
  normalizeVisibleTier,
} from "@/features/character/lib/characterTier";

const TIER_QUERY_CHANGED = "ergg-tier-filter-query-changed";

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(TIER_QUERY_CHANGED, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(TIER_QUERY_CHANGED, onChange);
  };
}

function readTierQuery() {
  const value = new URLSearchParams(window.location.search).get("tier");
  return value === null ? null : normalizeVisibleTier(value);
}

export function useTierFilterQuery() {
  return useSyncExternalStore(subscribe, readTierQuery, () => null);
}

export function replaceTierFilterQuery(tier: CharacterAnalysisTier) {
  const url = new URL(window.location.href);
  const currentTier = url.searchParams.get("tier");
  if (currentTier === null || currentTier === tier) return;

  url.searchParams.set("tier", tier);
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(TIER_QUERY_CHANGED));
}
