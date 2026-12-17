// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PartnerTypePopover } from "../components/CharacterAnalysisClient";
import { DeferredViewportSection } from "../components/DeferredViewportSection";

vi.mock("@/i18n/navigation", () => ({ Link: "a" }));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const popover = (
  <PartnerTypePopover
    partner={{
      role: "전사",
      fitRole: "돌진",
      members: [
        {
          profileKey: "1_5",
          characterCode: 1,
          characterName: "재키",
          weapon: 5,
          weaponName: "도끼",
        },
      ],
    }}
    membersLabel="실험체"
    profileUnit="명"
  />
);

it("mounts partner links and portraits on activation and removes them on dismissal", () => {
  act(() => root.render(popover));
  const trigger = container.querySelector("button")!;
  const panel = document.getElementById(trigger.getAttribute("aria-controls")!)!;
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(panel.querySelector("a, img")).toBeNull();

  act(() => trigger.focus());
  act(() => trigger.click());
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(panel.querySelector("a")?.getAttribute("href")).toBe("/character/1?weapon=5");
  expect(panel.querySelector('img[alt="재키"]')).toBeTruthy();

  act(() => trigger.click());
  expect(panel.querySelector("a, img")).toBeNull();
  act(() => trigger.click());
  act(() => {
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(panel.querySelector("a, img")).toBeNull();
});

it("supports hover and keyboard navigation between the trigger and partner links", () => {
  act(() => root.render(popover));
  const trigger = container.querySelector("button")!;
  act(() => {
    trigger.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
  });
  expect(container.querySelector("a")).toBeTruthy();
  act(() => {
    trigger.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" }));
  });
  expect(container.querySelector("a")).toBeNull();

  act(() => trigger.focus());
  act(() => container.querySelector("a")!.focus());
  expect(document.activeElement).toBe(container.querySelector("a"));
  act(() => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
    );
  });
  expect(document.activeElement).toBe(trigger);
  expect(container.querySelector("a, img")).toBeNull();
});

it("reserves space and mounts children only on the first intersection", () => {
  let notify!: (entries: { isIntersecting: boolean }[]) => void;
  const observe = vi.fn();
  const disconnect = vi.fn();
  const Observer = vi.fn(
    class {
      constructor(callback: typeof notify) {
        notify = callback;
      }
      observe = observe;
      disconnect = disconnect;
    }
  );
  vi.stubGlobal("IntersectionObserver", Observer);
  const Content = vi.fn(() => <p>패치 비교</p>);
  act(() =>
    root.render(
      <DeferredViewportSection>
        <Content />
      </DeferredViewportSection>
    )
  );
  const placeholder = container.querySelector('[role="status"]')!;
  expect(placeholder.classList.contains("min-h-80")).toBe(true);
  expect(Observer).toHaveBeenCalledWith(expect.any(Function), { rootMargin: "300px 0px" });
  expect(observe).toHaveBeenCalledWith(placeholder);
  act(() => notify([{ isIntersecting: false }]));
  expect(Content).not.toHaveBeenCalled();

  act(() => notify([{ isIntersecting: true }]));
  expect(container.textContent).toBe("패치 비교");
  expect(disconnect).toHaveBeenCalledOnce();
  act(() => notify([{ isIntersecting: false }]));
  expect(container.textContent).toBe("패치 비교");
  expect(Content).toHaveBeenCalledTimes(1);
});

it("renders a server placeholder and mounts on the client without IntersectionObserver", () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const section = (
    <DeferredViewportSection>
      <p>패치 비교</p>
    </DeferredViewportSection>
  );
  expect(renderToString(section)).not.toContain("패치 비교");
  act(() => root.render(section));
  expect(container.textContent).toBe("패치 비교");
});
