import { NextIntlClientProvider } from "next-intl";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import en from "@/../messages/en.json";
import ja from "@/../messages/ja.json";
import ko from "@/../messages/ko.json";
import zhHans from "@/../messages/zh-Hans.json";
import zhHant from "@/../messages/zh-Hant.json";
import {
  CharacterSkillBuildAnalyzer,
  TacticalSkillPanel,
} from "@/features/character/components/CharacterSkillBuildAnalyzer";
import type { TacticalSkillItem } from "@/features/character/lib/characterAnalysisData";
import type { TacticalSkillChoice } from "@/features/character/lib/characterBuildChoices";

vi.mock("@/shared/providers/L10nProvider", () => ({
  useL10nNamespace: () => ({ l10n: names }),
}));

function choice(code: number, pickRate = 75): TacticalSkillChoice {
  return { code, pickRate, totalGames: 100, winRate: 14.5, averageRank: 3, averageRP: 4.2 };
}

const fallback: TacticalSkillItem = {
  code: 30,
  games: 50,
  pickRate: 35,
  winRate: 11.2,
  avgRp: -2.3,
  avgLevel: 2.1,
  maxLevel: 3,
};
const coreSkill: TacticalSkillItem = {
  code: 70,
  games: 26,
  pickRate: 86,
  winRate: 12.1,
  avgRp: 2.5,
  avgLevel: 1.8,
};
const names = new Map([
  ["Skill/Group/Name/4000000", "<color=#fff>블링크</color>"],
  ["Skill/Group/Name/4103000", "초월"],
]);

function render(
  skills: TacticalSkillChoice[] = [],
  weaponTacticalSkills: TacticalSkillItem[] = [],
  coreTacticalSkills?: TacticalSkillItem[],
  locale = "ko",
  messages = ko
) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Seoul">
      <TacticalSkillPanel
        skills={skills}
        skillNames={names}
        coreTacticalSkills={coreTacticalSkills}
        weaponTacticalSkills={weaponTacticalSkills}
      />
    </NextIntlClientProvider>
  );
}

describe("detailed tactical skill choices", () => {
  it("uses only the selected core's choices, rates, RP and levels when available", () => {
    const html = render([choice(4000000)], [fallback], [coreSkill]);
    for (const value of ["초월", "86.0%", "12.1%", "+2.5", "레벨 2"]) {
      expect(html).toContain(value);
    }
    for (const value of ["블링크", "75.0%", "35.0%", "레벨 3"]) expect(html).not.toContain(value);
    expect(html).toContain('src="/images/tactical-skills/4103000.webp"');
    expect(html).not.toContain(ko.characterRebuild.cheatSheet.tacticalScope);
  });

  it("shows the core's tactical stats while the snapshot skill order loads", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
        <CharacterSkillBuildAnalyzer
          characterCode={10}
          tier="DIAMOND_PLUS"
          patchVersion="13.2"
          bestWeapon={1}
          mainCore={7200301}
          coreTacticalSkills={[coreSkill]}
        />
      </NextIntlClientProvider>
    );
    expect(html).toContain("초월");
    expect(html).toContain("86.0%");
    expect(html).not.toContain(ko.characterRebuild.cheatSheet.tacticalScope);
  });

  it("labels snapshot metrics as weapon data when the core has no choices", () => {
    const html = render([choice(4000000)], [fallback], []);
    expect(html).toContain("블링크");
    expect(html).not.toContain("color=#fff");
    expect(html).toContain("75.0%");
    expect(html).toContain("14.5%");
    expect(html).toContain("+4.2");
    expect(html).not.toContain("35.0%");
    expect(html).not.toContain("-2.3");
    expect(html).toContain("레벨 3");
    expect(html).toContain('src="/images/tactical-skills/4000000.webp"');
    expect(html).not.toContain(ko.characterDetailed.empty.tacticalSkills);
    expect(html).toContain(ko.characterRebuild.cheatSheet.tacticalScope);
  });

  it("shows fallback choices, their average RP and the highest recorded level when snapshots are empty", () => {
    const html = render([], [fallback], []);
    expect(html).toContain("블링크");
    expect(html).toContain("35.0%");
    expect(html).toContain("11.2%");
    expect(html).toContain("-2.3");
    expect(html).toContain("레벨 3");
    expect(html).toContain('src="/images/tactical-skills/4000000.webp"');
    expect(html).toContain(ko.characterRebuild.cheatSheet.tacticalScope);
  });

  it("resolves three-digit tactical IDs and their matching group level metadata", () => {
    const html = render([choice(4115000)], [{ ...fallback, code: 160, maxLevel: 2 }]);
    expect(html).toContain("레벨 2");
    expect(html).toContain('src="/images/tactical-skills/4115000.webp"');
    expect(html).not.toContain("레벨 3");
  });

  it("sorts by pick rate, shows the top two choices with an expand button and preserves input order", () => {
    const skills = [
      choice(4100100, 2),
      choice(4000000, 50),
      choice(4116000, 15),
      choice(4100400, 25),
      choice(4100500, 8),
    ];
    const before = structuredClone(skills);
    const html = render(skills);
    const icons = [...html.matchAll(/src="\/images\/tactical-skills\/(\d+)\.webp"/g)];
    expect(icons.map((icon) => Number(icon[1]))).toEqual([4000000, 4100400]);
    expect(html).toContain("더보기 (2/5)");
    expect(html).toContain('aria-expanded="false"');
    expect(skills).toEqual(before);
    expect(html).toContain(">4100400</h5>");
  });

  it("omits unknown levels and displays a dash for unavailable RP rather than fabricating statistics", () => {
    const html = render([], [{ code: 99, games: 5, pickRate: 0, winRate: 0 }]);
    expect(html).toContain(">99</h5>");
    expect(html).toContain("0.0%");
    expect(html).toContain("—");
    expect(html).not.toContain("레벨");
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("+0.0");
  });

  it("uses average level only for the matching choice and leaves other levels unknown", () => {
    const html = render(
      [choice(4000000), choice(4116000)],
      [{ ...fallback, maxLevel: undefined, avgLevel: 1.8 }]
    );
    expect(html.match(/레벨 2/g)).toHaveLength(1);
    expect(html).not.toContain("레벨 3");
  });

  it("retains the empty message when neither source has choices", () => {
    const html = render();
    expect(html).toContain(ko.characterDetailed.empty.tacticalSkills);
    expect(html).not.toContain(ko.characterRebuild.cheatSheet.tacticalScope);
    expect(html).not.toContain("<li");
  });

  it("uses existing localized metric and level labels for every supported locale", () => {
    for (const [locale, messages] of Object.entries({
      ko,
      en,
      ja,
      "zh-Hans": zhHans,
      "zh-Hant": zhHant,
    })) {
      const html = render([], [fallback], [], locale, messages);
      expect(html).toContain(messages.characterDetailed.sections.tacticalSkills);
      expect(html).toContain(messages.characterDetailed.stats.pickRate);
      expect(html).toContain(messages.characterDetailed.stats.winRate);
      expect(html).toContain(messages.characterDetailed.stats.averageRp);
      expect(html).toContain(messages.characterRebuild.cheatSheet.tacticalScope);
      expect(html).toContain(
        messages.characterRebuild.cheatSheet.tacticalLevel.replace("{level}", "3")
      );
    }
  });
});
