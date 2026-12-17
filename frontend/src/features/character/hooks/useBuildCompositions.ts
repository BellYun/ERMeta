import { useEffect, useRef, useState } from "react";
import {
  CHARACTER_LAB_PATCH,
  normalizeCharacterLabData,
  type CharacterBuildComposition,
  type CharacterLabBuild,
} from "@/features/character/lib/characterAnalysisData";
import { fetchStaticJson } from "@/shared/lib/staticJson";

export function useBuildCompositions(build: CharacterLabBuild | null) {
  const [byBuild, setByBuild] = useState<Map<string, CharacterBuildComposition[]>>();
  const requested = useRef<number | null>(null);
  const character = build?.compositionsDeferred ? build.characterNum : null;

  useEffect(() => {
    if (character == null || requested.current === character) return;
    requested.current = character;
    void fetchStaticJson<unknown>(`/data/${CHARACTER_LAB_PATCH}/character-lab/${character}.json.gz`)
      .then((shard) => {
        if (!shard || requested.current !== character) return;
        // Ranks and resilience already came from the server. Only merge exact-build compositions.
        const { builds } = normalizeCharacterLabData(
          character,
          shard,
          null,
          CHARACTER_LAB_PATCH,
          new Map()
        );
        setByBuild(new Map(builds.map((entry) => [entry.buildKey, entry.compositions ?? []])));
      })
      .catch(() => {
        // Keep the initial build data when the static shard cannot be read.
      });
  }, [character]);

  const compositions = build?.compositionsDeferred && byBuild?.get(build.buildKey);
  return build && compositions ? { ...build, compositions, compositionsDeferred: false } : build;
}
