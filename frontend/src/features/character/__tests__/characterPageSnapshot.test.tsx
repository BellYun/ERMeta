// @vitest-environment happy-dom
import { gzipSync } from "node:zlib";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { buildCharacterStatsResponse } from "@/features/character/lib/characterStatsShared";

vi.mock("next-intl", () => ({
  useLocale: () => "ko",
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/i18n/navigation", () => ({ Link: "a" }));
vi.mock("@/shared/providers/L10nProvider", () => {
  const localization = { l10n: new Map() };
  return { useL10n: () => localization, useL10nNamespace: () => localization };
});
vi.mock("@/features/character/components/RoleComboRpPanel", () => ({
  RoleComboRpPanel: () => null,
}));
vi.mock("@/features/character/components/PatchComparisonTab", () => ({
  PatchComparisonTab: () => null,
}));
vi.mock("@/features/character/components/PatchLogTab", () => ({ PatchLogTab: () => null }));
vi.mock("@/features/character/components/CharacterDetailedAnalyzer", () => ({
  CharacterDetailedAnalyzer: () => null,
}));

it("loads builds and stats from the server pointer and only defers history for the initial tier", async () => {
  vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", "https://snapshot.example");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const requestIdle = vi.fn(() => 1);
  const cancelIdle = vi.fn();
  vi.stubGlobal("requestIdleCallback", requestIdle);
  vi.stubGlobal("cancelIdleCallback", cancelIdle);

  const code = 1;
  const patches = ["13.2", "12.6", "12.5"];
  const pointer = { version: "abcdef0123456789", statsPatches: patches };
  const base = `/api/season-snapshot/${pointer.version}`;
  const buildUrl = `${base}/builds/traits/13.2-1.json.gz`;
  const statsUrl = `${base}/stats/13.2.json`;
  const historyUrl = `${base}/character-stats/1.json`;
  const fetch = vi.fn(async (url: string) => {
    if (url === buildUrl) return new Response(new Uint8Array(gzipSync("[]")));
    if (url === statsUrl) return Response.json([]);
    if (url === historyUrl) return Response.json({});
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetch);

  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    const snapshot = await import("@/features/season-recap/lib/seasonSnapshot");
    const seed = vi.spyOn(snapshot, "seedRemoteSnapshotPointer");
    const utils = await import("@/features/character/components/utils");
    const history = vi.spyOn(utils, "fetchStatsHistory");
    const { CharacterAnalysisClient } = await import("../components/CharacterAnalysisClient");
    const stats = (patch: string) => buildCharacterStatsResponse([], code, patch, "DIAMOND_PLUS");

    await act(() =>
      root.render(
        <CharacterAnalysisClient
          code={code}
          initialPatches={patches}
          initialStats={stats(patches[0])}
          initialPrevStats={stats(patches[1])}
          snapshotPointer={pointer}
        />
      )
    );
    expect(seed).toHaveBeenCalledWith(pointer);
    expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([buildUrl, statsUrl].sort());
    expect(requestIdle).toHaveBeenCalledTimes(1);
    expect(history).not.toHaveBeenCalled();

    const [diamond, meteorite] = container.querySelectorAll<HTMLButtonElement>(
      'button[data-voc-action="character_analysis_tier"]'
    );
    await act(() => meteorite.click());
    expect(cancelIdle).toHaveBeenCalledWith(1);
    expect(history).toHaveBeenCalledWith(code, patches, "METEORITE_PLUS");
    expect(fetch.mock.calls.map(([url]) => url)).toContain(historyUrl);
    await act(() => diamond.click());
    expect(history).toHaveBeenCalledWith(code, patches, "DIAMOND_PLUS");
    expect(requestIdle).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls.every(([url]) => url.startsWith(base + "/"))).toBe(true);
  } finally {
    act(() => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
