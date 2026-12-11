import { describe, expect, it } from "vitest";
import { normalizeVisibleTier } from "@/features/character/lib/characterTier";

describe("normalizeVisibleTier", () => {
  it.each(["unknown", "", null, undefined])("falls back for %s", (value) => {
    expect(normalizeVisibleTier(value)).toBe("DIAMOND_PLUS");
  });

  it.each(["DIAMOND_PLUS", "METEORITE_PLUS", "MITHRIL_PLUS"])(
    "keeps the visible tier %s",
    (value) => {
      expect(normalizeVisibleTier(value)).toBe(value);
    }
  );
});
