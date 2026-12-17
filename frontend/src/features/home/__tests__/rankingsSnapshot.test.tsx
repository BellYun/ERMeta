// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({ Link: "a" }));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({ number: String }),
}));
vi.mock("@/features/character/components/CharacterSearchCombobox", () => ({
  CharacterSearchCombobox: () => null,
}));
vi.mock("@/features/rankings/components/TierRankingTable", () => ({
  TierRankingTable: () => null,
}));

it("uses server rankings on mount and the seeded proxy URL when a different patch is selected", async () => {
  vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", "https://snapshot.example");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const fetch = vi.fn().mockResolvedValue(Response.json([]));
  vi.stubGlobal("fetch", fetch);

  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    const { HomeDashboardSections } =
      await import("@/features/home/components/HomeDashboardSections");
    const patches = ["13.2", "12.6"];
    const version = "abcdef0123456789";
    await act(() =>
      root.render(
        <HomeDashboardSections
          defaultPatch="13.2"
          patches={patches}
          homeMetaStats={{
            patchVersion: "13.2",
            previousPatch: "12.6",
            rows: [
              {
                characterNum: 1,
                bestWeapon: 1,
                tier: "DIAMOND",
                patchVersion: "13.2",
                totalGames: 123,
                totalWins: 12,
                totalTop3: 30,
                totalRP: 1230,
                averageRank: 4,
              },
            ],
          }}
          snapshotPointer={{ version, statsPatches: patches }}
          rankingOnly
        />
      )
    );
    const select = container.querySelector("select")!;
    expect(Array.from(select.options, (option) => option.value)).toEqual(patches);
    expect(container.textContent).toContain("123");
    expect(fetch).not.toHaveBeenCalled();

    await act(() => {
      select.value = "12.6";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `/api/season-snapshot/${version}/stats/12.6.json`,
    ]);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
