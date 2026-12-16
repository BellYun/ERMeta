// @vitest-environment happy-dom
import { gzipSync } from "node:zlib";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, expect, it, vi } from "vitest";
import { buildCharacterStatsResponse } from "@/features/character/lib/characterStatsShared";
import { CharacterAnalysisClient } from "../components/CharacterAnalysisClient";

// The snapshot URL is resolved once when the character page modules load.
vi.hoisted(() => {
  vi.stubEnv("NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL", "https://snapshot.example");
});
afterAll(() => vi.unstubAllEnvs());

function labBuild(weaponCode: number, trait: number, sampleGames: number) {
  const buildKey = `2_${weaponCode}_${trait}`;
  return [
    buildKey,
    {
      sampleGames,
      recommendedCompositions: [
        {
          buildKey,
          members: [
            { characterNum: 2, weaponCode },
            { characterNum: 1, weaponCode: 16 },
            { characterNum: 10, weaponCode: 1 },
          ],
          games: sampleGames,
          adjustedResidual: 1.5,
        },
      ],
    },
  ];
}

const labShard = gzipSync(
  JSON.stringify(
    Object.fromEntries([
      labBuild(9, 7000401, 100),
      labBuild(9, 7100201, 60),
      labBuild(10, 7000401, 80),
    ])
  )
);

vi.mock("node:fs", () => {
  function readFileSync(path: string) {
    if (path.endsWith("/character-lab/2.json.gz")) return labShard;
    if (path.endsWith("/character-lab-power-ranks.json") || path.endsWith("/team-resilience.json"))
      return "{}";
    throw new Error(`Unexpected fixture read: ${path}`);
  }
  return { readFileSync, default: { readFileSync } };
});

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
  }
});

it.each([200, 404])(
  "restores deferred preset and weapon compositions from one shard (HTTP %i)",
  async (status) => {
    const { getCharacterLabData, getInitialCharacterLabData } =
      await import("../lib/characterAnalysisServer");
    const { getRepresentativeWeaponCode, resolveWeaponName } = await import("../lib/weaponMap");
    const panels = await import("../components/BuildAnalysisPanels");
    const code = 2;
    const initial = getInitialCharacterLabData(code);
    const full = getCharacterLabData(code);
    const weapon = getRepresentativeWeaponCode(code);
    const [first, second] = full.builds.filter((build) => build.weaponCode === weapon);
    const other = full.builds.find((build) => build.weaponCode !== weapon)!;
    expect(initial.builds.filter((build) => build.compositions?.length)).toEqual([first]);
    expect(second.compositions?.length).toBeGreaterThan(0);
    expect(other.compositions?.length).toBeGreaterThan(0);

    const path = `/data/${initial.patch}/character-lab/${code}.json.gz`;
    let respondToShard!: (response: Response) => void;
    const shard = new Promise<Response>((resolve) => {
      respondToShard = resolve;
    });
    const fetch = vi.fn(async (url: string) =>
      url === path ? shard : new Response(null, { status: 404 })
    );
    const requests = () => fetch.mock.calls.filter(([url]) => url === path).length;
    const panel = vi.spyOn(panels, "PowerCurve").mockReturnValue(null);
    const selected = () => panel.mock.lastCall?.[0].build;
    const staticJson = await import("@/shared/lib/staticJson");
    const read = vi.spyOn(staticJson, "fetchStaticJson");
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const previousUrl = window.location.href;
    window.history.replaceState(null, "", `/ko/character/${code}`);
    const container = document.createElement("div");
    const root = createRoot(container);
    const buttons = (action: string) =>
      container.querySelectorAll<HTMLButtonElement>(
        `button[data-voc-action="character_analysis_${action}"]`
      );

    try {
      await act(() =>
        root.render(
          <CharacterAnalysisClient
            code={code}
            initialPatches={[initial.patch]}
            initialStats={buildCharacterStatsResponse([], code, initial.patch, "DIAMOND_PLUS")}
            labData={initial}
          />
        )
      );
      expect(container.querySelector(`img[src="/characters/mini/${code}.webp"]`)).toBeTruthy();
      expect(selected()).toEqual(first);
      expect(requests()).toBe(0);

      await act(() => buttons("build_preset")[1].click());
      expect(selected()).toMatchObject({ buildKey: second.buildKey, compositions: [] });
      expect(requests()).toBe(1);

      const weaponButton = Array.from(buttons("weapon")).find((button) =>
        button.textContent?.includes(resolveWeaponName(other.weaponCode))
      );
      await act(() => weaponButton!.click());
      expect(selected()).toMatchObject({ buildKey: other.buildKey, compositions: [] });

      await act(async () => {
        respondToShard(new Response(status === 200 ? new Uint8Array(labShard) : null, { status }));
        const index = read.mock.calls.findIndex(([url]) => url === path);
        await read.mock.results[index].value;
      });
      expect(selected()).toMatchObject({
        ...other,
        compositions: status === 200 ? other.compositions : [],
      });
      await act(() => buttons("weapon")[0].click());
      await act(() => buttons("build_preset")[1].click());
      expect(selected()).toMatchObject({
        ...second,
        compositions: status === 200 ? second.compositions : [],
      });
      expect(requests()).toBe(1);
    } finally {
      act(() => root.unmount());
      window.history.replaceState(null, "", previousUrl);
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  }
);
