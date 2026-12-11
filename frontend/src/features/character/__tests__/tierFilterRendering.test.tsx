// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import ko from "@/../messages/ko.json";
import { CharacterHeader } from "@/features/character/components/CharacterHeader";
import { FilterProvider } from "@/features/home/components/FilterContext";
import { GlobalFilter } from "@/features/home/components/GlobalFilter";
import { RankingsHeader } from "@/features/rankings/components/RankingsHeader";
import { L10nProvider } from "@/shared/providers/L10nProvider";

vi.mock("@/features/character/components/CharacterSearchCombobox", () => ({
  CharacterSearchCombobox: () => null,
}));

it.each([
  {
    screen: "캐릭터 분석",
    filter: (
      <CharacterHeader
        earlyDeathRate={null}
        loading={false}
        selectedCode={1}
        selectedTier="MITHRIL_PLUS"
        setSelectedTier={vi.fn()}
        patches={["13.2"]}
        selectedPatch="13.2"
        setSelectedPatch={vi.fn()}
        selectedWeapon={null}
        stats={null}
        charTier={null}
        currentPatch="13.2"
      />
    ),
  },
  { screen: "랭킹", filter: <RankingsHeader /> },
  { screen: "홈", filter: <GlobalFilter /> },
])("$screen 필터의 미스릴+ 선택지에 미스릴 아이콘을 표시한다", ({ filter }) => {
  const html = renderToStaticMarkup(
    <L10nProvider initialMessages={ko}>
      <FilterProvider initialPatches={["13.2"]}>{filter}</FilterProvider>
    </L10nProvider>
  );
  const page = new DOMParser().parseFromString(html, "text/html");
  const mithril = Array.from(page.querySelectorAll('[role="radio"]')).find(
    (option) => option.textContent === "미스릴+"
  );
  expect(mithril?.querySelector("img")?.getAttribute("src")).toBe("/images/tiers/mithril.webp");
});
