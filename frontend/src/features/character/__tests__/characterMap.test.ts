import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { CHARACTER_CODES } from "@/features/character/components/constants";
import {
  buildFallbackMap,
  getCharacterHalfImageUrl,
  getCharacterImageUrl,
  getCharacterMiniWebpUrl,
  getCharacterName,
  getComboRoles,
  isKnownCharacterCode,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { selectCharacterPatches } from "@/features/patches/lib/getPatches";
import { L10N_CORE_SEEDS } from "@/generated/l10nCoreSeeds";
import { getDefaultWeaponForCharacter } from "../../../../const/characterBestWeapons";

describe("current character roster", () => {
  it("ships a mini WebP for each playable character and falls back for unknown codes", () => {
    for (const code of CHARACTER_CODES) {
      const url = getCharacterMiniWebpUrl(code);
      expect(url).toBe(`/characters/mini/${code}.webp`);
      expect(existsSync(join(process.cwd(), "public", url)), url).toBe(true);
    }
    expect(getCharacterMiniWebpUrl(-1)).toBe(getCharacterImageUrl(-1));
    expect(getCharacterMiniWebpUrl(-1)).toBe("/characters/placeholder.png");
  });

  it("serves an existing Half portrait for every character, falling back to Mini when missing", () => {
    for (const code of CHARACTER_CODES) {
      const url = decodeURIComponent(getCharacterHalfImageUrl(code));
      expect(existsSync(join(process.cwd(), "public", url)), url).toBe(true);
    }
    expect(getCharacterHalfImageUrl(89)).toBe(getCharacterImageUrl(89));
  });

  it("registers Lucia with her static name and portraits", () => {
    expect(getCharacterName(90)).toBe("루치아");
    expect(isKnownCharacterCode(90)).toBe(true);
    expect(getCharacterImageUrl(90)).toBe("/CharactER/090.%20Lucia/02.%20Default/Mini.png");
    expect(getCharacterMiniWebpUrl(90)).toBe("/characters/mini/90.webp");
  });

  it("includes Seres in the statically generated character pages", () => {
    expect(CHARACTER_CODES).toContain(91);
    expect(getCharacterName(91)).toBe("세레스");
    expect(getCharacterImageUrl(91)).toBe("/characters/91.png");
    expect(getCharacterMiniWebpUrl(91)).toBe("/characters/mini/91.webp");
    expect(getComboRoles(91, 16)).toEqual(["탱커", "지원가"]);
    expect(sitemap().some((entry) => entry.url.endsWith("/character/91"))).toBe(true);
    expect(selectCharacterPatches(91, ["12.4", "12.3"])).toEqual(["12.5"]);
    expect(selectCharacterPatches(91, ["12.6", "12.5", "12.4"])).toEqual(["12.6", "12.5"]);
    expect(selectCharacterPatches(90, ["12.4", "12.3"])).toEqual(["12.4", "12.3"]);
  });

  it("registers Meissa as a bow user starting in patch 13.2", () => {
    expect(CHARACTER_CODES).toContain(92);
    expect(getCharacterName(92)).toBe("메이사");
    expect(getCharacterMiniWebpUrl(92)).toBe("/characters/mini/92.webp");
    expect(getDefaultWeaponForCharacter(92)?.weaponCode).toBe(7);
    expect(getComboRoles(92, 7)).toEqual(["원거리 딜러"]);
    expect(sitemap().some((entry) => entry.url.endsWith("/character/92"))).toBe(true);
    expect(selectCharacterPatches(92, ["12.7", "12.6"])).toEqual(["13.2"]);
    expect(selectCharacterPatches(92, ["13.2", "12.7"])).toEqual(["13.2"]);
  });

  it.each([
    ["Korean", "메이사"],
    ["English", "Meissa"],
    ["Japanese", "メイサ"],
  ] as const)("localizes Meissa from the %s core seed", (language, name) => {
    const l10n = new Map(Object.entries(L10N_CORE_SEEDS[language]));
    expect(l10n.get("Character/Name/92")).toBe(name);
    expect(resolveCharacterName(92, l10n, buildFallbackMap())).toBe(name);
  });
});

describe("character role overrides", () => {
  it.each([
    [58, 10, "헤이즈"],
    [89, 9, "크레이버"],
    [90, 11, "루치아"],
  ])("classifies %s_%s %s as a skill dealer", (characterCode, weaponCode) => {
    expect(getComboRoles(characterCode, weaponCode)).toEqual(["스킬딜러"]);
  });
});
