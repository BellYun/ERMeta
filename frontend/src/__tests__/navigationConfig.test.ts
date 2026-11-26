import { describe, expect, it, vi } from "vitest";
import { getNavigationConfig } from "@/components/layout/navigationConfig";

// The Next.js navigation entry uses extensionless imports that Vitest runs as native ESM.
vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) =>
    locale === "ko" ? href : `/${locale}${href === "/" ? "" : href}`,
}));

describe("getNavigationConfig", () => {
  it("keeps the localized home separate from the four primary links", () => {
    const { home, primary } = getNavigationConfig("/en/rankings");

    expect(home.href).toBe("/en");
    expect(primary.map(({ href }) => href)).toEqual([
      "/en/rankings",
      "/en/character/1",
      "/en/synergy-detail",
      "/en/patches",
    ]);
  });

  it("groups the four lab links with the configured patch and BETA badge", () => {
    const { lab } = getNavigationConfig("/ja/patch-analysis/12.1", "12.2");

    expect(lab.map(({ href }) => href)).toEqual([
      "/ja/character-lab",
      "/ja/character-recommendation",
      "/ja/patch-analysis/12.2",
      "/ja/season11-recap",
    ]);
    expect(lab.find(({ badge }) => badge === "BETA")?.labelKey).toBe("characterRecommendation");
  });

  it.each([
    ["/", "home"],
    ["/en/rankings", "characterRankings"],
    ["/ja/character/7", "characterAnalysis"],
    ["/synergy-detail", "synergyRecommendation"],
    ["/en/trio-builder", "synergyRecommendation"],
    ["/patches/12.2", "patchNotes"],
    ["/ja/character-lab", "characterLab"],
    ["/character-recommendation", "characterRecommendation"],
    ["/en/patch-analysis/12.1", "patchAnalysisNav"],
    ["/season11-recap", "seasonRecap"],
  ])("marks the matching navigation entry for %s", (pathname, expectedLabel) => {
    const { home, primary, lab } = getNavigationConfig(pathname);
    const active = [home, ...primary, ...lab].filter(({ isActive }) => isActive);

    expect(active.map(({ labelKey }) => labelKey)).toEqual([expectedLabel]);
  });
});
