// @vitest-environment happy-dom

import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ko from "@/../messages/ko.json";
import { CharacterHeader } from "@/components/features/character-analysis/CharacterHeader";
import { buildCharacterStatsResponse, type CharacterStatsResponse } from "@/lib/characterStatsShared";

vi.mock("@/components/L10nProvider", () => ({
  useL10n: () => ({ l10n: new Map() }),
}));

describe("character header KPI tooltips", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  function renderHeader(stats: CharacterStatsResponse | null = null) {
    act(() => {
      root.render(
        <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
          <CharacterHeader
            earlyDeathRate={12.5}
            loading={false}
            selectedCode={10}
            selectedTier="DIAMOND_PLUS"
            setSelectedTier={vi.fn()}
            patches={[]}
            selectedPatch={null}
            setSelectedPatch={vi.fn()}
            selectedWeapon={null}
            stats={stats}
            charTier={null}
            currentPatch={null}
          />
        </NextIntlClientProvider>
      );
    });
  }

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  function trigger(label: string) {
    return Array.from(container.querySelectorAll("dt button")).find(
      (button) => button.textContent === label
    ) as HTMLButtonElement;
  }

  function tooltip() {
    return container.querySelector('[role="tooltip"]');
  }

  function moveMouse(target: Element, type: "mouseover" | "mouseout") {
    act(() => target.dispatchEvent(new MouseEvent(type, { bubbles: true })));
  }

  it("shows no ranked metrics when the snapshot has no games for the character", () => {
    renderHeader(buildCharacterStatsResponse([], 10, "13.2", "DIAMOND_PLUS"));

    for (const label of ["승률", "픽률", "평균 RP"]) {
      const metric = Array.from(container.querySelectorAll("dt")).find(
        (dt) => (dt.querySelector("button")?.textContent ?? dt.textContent) === label
      );
      expect(metric?.nextElementSibling?.textContent).toBe("—");
    }
  });

  it.each([
    ["사출률", ko.characterHeader.earlyDeathRateTooltip],
    ["평균 RP", ko.characterHeader.averageRpTooltip],
  ])(
    "shows the %s tooltip on hover and focus and hides it on leave and blur",
    (label, description) => {
      renderHeader();
      const button = trigger(label);

      expect(tooltip()).toBeNull();
      moveMouse(button, "mouseover");
      expect(tooltip()?.textContent).toBe(description);
      moveMouse(button, "mouseout");
      expect(tooltip()).toBeNull();

      act(() => button.focus());
      expect(tooltip()?.textContent).toBe(description);
      expect(tooltip()?.id).toBe(button.getAttribute("aria-describedby"));
      act(() => button.blur());
      expect(tooltip()).toBeNull();
    }
  );

  it("toggles the tooltip on touch even when hover and focus arrive before click", () => {
    renderHeader();
    const button = trigger("사출률");
    const tap = () => {
      act(() =>
        button.dispatchEvent(
          new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" })
        )
      );
      moveMouse(button, "mouseover");
      act(() => button.focus());
      act(() => button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
    };

    tap();
    expect(tooltip()?.textContent).toBe(ko.characterHeader.earlyDeathRateTooltip);
    tap();
    expect(tooltip()).toBeNull();
  });
});
