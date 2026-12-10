export const DEFAULT_CHARACTER_ANALYSIS_TIER = "DIAMOND_PLUS";

export const CHARACTER_ANALYSIS_TIERS = ["DIAMOND_PLUS", "METEORITE_PLUS", "MITHRIL_PLUS"] as const;

export type CharacterAnalysisTier = (typeof CHARACTER_ANALYSIS_TIERS)[number];

export const ENABLE_MITHRIL_PLUS_FILTER = false;

export const VISIBLE_TIER_FILTER_OPTIONS: readonly CharacterAnalysisTier[] =
  CHARACTER_ANALYSIS_TIERS.filter((tier) => ENABLE_MITHRIL_PLUS_FILTER || tier !== "MITHRIL_PLUS");

export const TIER_ICON_SRC = {
  DIAMOND_PLUS: "/images/tiers/diamond.webp",
  METEORITE_PLUS: "/images/tiers/meteorite.webp",
  MITHRIL_PLUS: "/images/tiers/mithril.webp",
} as const satisfies Record<CharacterAnalysisTier, string>;

export const TIER_FILTER_LABEL_KEY = {
  DIAMOND_PLUS: "tiers.DIAMOND",
  METEORITE_PLUS: "tiers.METEORITE",
  MITHRIL_PLUS: "tiers.MITHRIL",
} as const satisfies Record<CharacterAnalysisTier, string>;

export function normalizeVisibleTier(value: string | null | undefined): CharacterAnalysisTier {
  return (
    VISIBLE_TIER_FILTER_OPTIONS.find((tier) => tier === value) ?? DEFAULT_CHARACTER_ANALYSIS_TIER
  );
}
