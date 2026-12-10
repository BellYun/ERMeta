import { describe, it, expect } from "vitest";
import characterBestWeapons from "@/../const/characterBestWeapons.json";
import { createSynergyDetailSelectionStore } from "@/features/synergy/components/synergy-detail/SynergyDetailSelectionStore";
import {
  computeNextAllies,
  getAllCharWeaponItems,
  parseAllyFromParams,
  type AllySelection,
} from "@/features/synergy/components/synergy-detail/WeaponAllySelector";
import { OFFICIAL_CONTROL_DIFFICULTY_BY_PROFILE } from "@/generated/characterControlDifficulty";

const item = (charCode: number, weaponCode: number) => ({
  charCode,
  weaponCode,
  weaponLabel: "",
});

describe("character weapon options", () => {
  it("covers every official character and weapon in the catalog and shared picker", () => {
    const officialKeys = Object.keys(OFFICIAL_CONTROL_DIFFICULTY_BY_PROFILE);
    const registeredKeys = Object.entries(characterBestWeapons).flatMap(([code, weapons]) =>
      weapons.map((weapon) => `${code}:${weapon.weaponCode}`)
    );
    expect(registeredKeys.toSorted()).toEqual(officialKeys.toSorted());

    // Alex switches weapons in one loadout and is presented as one all-weapons option.
    const selectableKeys = [
      ...new Set(officialKeys.map((key) => (key.startsWith("27:") ? "27:0" : key))),
    ];
    expect(
      getAllCharWeaponItems()
        .map((option) => `${option.charCode}:${option.weaponCode}`)
        .toSorted()
    ).toEqual(selectableKeys.toSorted());
  });

  it("offers Cathy with both dagger and dual swords in the shared ally and focus pool list", () => {
    expect(getAllCharWeaponItems().filter((option) => option.charCode === 23)).toEqual([
      { charCode: 23, weaponCode: 15, weaponLabel: "단검" },
      { charCode: 23, weaponCode: 18, weaponLabel: "쌍검" },
    ]);
  });

  it("shows Shoichi only with dagger and Alex only as an all-weapons choice", () => {
    expect(getAllCharWeaponItems().filter((option) => option.charCode === 18)).toEqual([
      { charCode: 18, weaponCode: 15, weaponLabel: "단검" },
    ]);
    expect(getAllCharWeaponItems().filter((option) => option.charCode === 27)).toEqual([
      item(27, 0),
    ]);
  });
});

describe("parseAllyFromParams", () => {
  it("returns null when the key is absent", () => {
    const params = new URLSearchParams();
    expect(parseAllyFromParams(params, "ally1", "w1")).toBeNull();
  });

  it("parses charCode without weapon", () => {
    const params = new URLSearchParams("ally1=5");
    expect(parseAllyFromParams(params, "ally1", "w1")).toEqual({
      charCode: 5,
      weaponCode: null,
    });
  });

  it("parses charCode + weaponCode", () => {
    const params = new URLSearchParams("ally1=5&w1=3");
    expect(parseAllyFromParams(params, "ally1", "w1")).toEqual({
      charCode: 5,
      weaponCode: 3,
    });
  });

  it("restores Alex as a single all-weapons selection from an old weapon URL", () => {
    const params = new URLSearchParams("ally1=27&w1=9");
    expect(parseAllyFromParams(params, "ally1", "w1")).toEqual({
      charCode: 27,
      weaponCode: null,
    });
  });

  it("restores an old Shoichi all-weapons URL as dagger", () => {
    const params = new URLSearchParams("ally1=18");
    expect(parseAllyFromParams(params, "ally1", "w1")).toEqual({
      charCode: 18,
      weaponCode: 15,
    });
  });

  it("returns null when charCode is not a valid integer", () => {
    const params = new URLSearchParams("ally1=notanumber");
    expect(parseAllyFromParams(params, "ally1", "w1")).toBeNull();
  });
});

describe("computeNextAllies", () => {
  it("fills ally1 slot when no allies are selected", () => {
    const next = computeNextAllies(null, null, item(10, 2));
    expect(next).toEqual([{ charCode: 10, weaponCode: 2 }, null]);
  });

  it("fills ally2 slot when ally1 is occupied", () => {
    const a1: AllySelection = { charCode: 10, weaponCode: 2 };
    const next = computeNextAllies(a1, null, item(20, 5));
    expect(next).toEqual([a1, { charCode: 20, weaponCode: 5 }]);
  });

  it("treats weaponCode 0 as null in selection", () => {
    const next = computeNextAllies(null, null, item(30, 0));
    expect(next).toEqual([{ charCode: 30, weaponCode: null }, null]);
  });

  it("returns null (no change) when both slots are full", () => {
    const a1: AllySelection = { charCode: 1, weaponCode: 1 };
    const a2: AllySelection = { charCode: 2, weaponCode: 2 };
    expect(computeNextAllies(a1, a2, item(3, 3))).toBeNull();
  });

  it("removes ally1 when tapping the already-selected ally1 item", () => {
    const a1: AllySelection = { charCode: 10, weaponCode: 2 };
    const a2: AllySelection = { charCode: 20, weaponCode: 5 };
    const next = computeNextAllies(a1, a2, item(10, 2));
    expect(next).toEqual([a2, null]);
  });

  it("removes ally2 when tapping the already-selected ally2 item", () => {
    const a1: AllySelection = { charCode: 10, weaponCode: 2 };
    const a2: AllySelection = { charCode: 20, weaponCode: 5 };
    const next = computeNextAllies(a1, a2, item(20, 5));
    expect(next).toEqual([a1, null]);
  });

  it("matches already-selected when stored weaponCode is null but item weaponCode is 0", () => {
    const a1: AllySelection = { charCode: 27, weaponCode: null };
    const next = computeNextAllies(a1, null, item(27, 0));
    // same char+weapon → remove
    expect(next).toEqual([null, null]);
  });

  describe("slot replacement", () => {
    const a1: AllySelection = { charCode: 10, weaponCode: 2 };
    const a2: AllySelection = { charCode: 20, weaponCode: 5 };

    it("replaces either slot without moving the other selection", () => {
      expect(computeNextAllies(a1, a2, item(30, 7), 0)).toEqual([
        { charCode: 30, weaponCode: 7 },
        a2,
      ]);
      expect(computeNextAllies(a1, a2, item(27, 0), 1)).toEqual([
        a1,
        { charCode: 27, weaponCode: null },
      ]);
    });

    it("lets the selected ally change weapons", () => {
      expect(computeNextAllies(a1, a2, item(10, 7), 0)).toEqual([
        { charCode: 10, weaponCode: 7 },
        a2,
      ]);
    });

    it("leaves the slots intact when the replacement is the current pick", () => {
      expect(computeNextAllies(a1, a2, item(10, 2), 0)).toBeNull();
      const alex: AllySelection = { charCode: 27, weaponCode: null };
      expect(computeNextAllies(a1, alex, item(27, 0), 1)).toBeNull();
    });

    it("rejects the other ally with either the same or a different weapon", () => {
      expect(computeNextAllies(a1, a2, item(20, 5), 0)).toBeNull();
      expect(computeNextAllies(a1, a2, item(10, 7), 1)).toBeNull();
    });

    it("keeps normal toggle behavior when the replacement slot is null", () => {
      expect(computeNextAllies(a1, a2, item(10, 2), null)).toEqual([a2, null]);
    });
  });
});

describe("handleSelect callback stability (integration)", () => {
  /**
   * This test documents the invariant that the callback dependency set
   * of handleSelect must NOT include ally1/ally2/selectedAllies/isSelected.
   * The actual stability is enforced by computeNextAllies being a pure
   * external function + the scoped store's getState() carrying the latest values.
   *
   * If a future refactor adds those deps back, the callback identity
   * would change on every selection, breaking CharWeaponCell's React.memo
   * and causing the 2nd-tap touch delay to return.
   */
  it("computeNextAllies is a free-standing pure function independent of React state", () => {
    // Smoke check: import points to a function, not a hook
    expect(typeof computeNextAllies).toBe("function");
    // Calling twice with the same inputs yields structurally equal outputs
    const [a, b] = [
      computeNextAllies(null, null, item(1, 1)),
      computeNextAllies(null, null, item(1, 1)),
    ];
    expect(a).toEqual(b);
  });
});

describe("SynergyDetailSelectionStore", () => {
  it("stores both slots atomically for the next consecutive input", () => {
    const store = createSynergyDetailSelectionStore([null, null]);
    const next: [AllySelection, AllySelection] = [
      { charCode: 10, weaponCode: 2 },
      { charCode: 20, weaponCode: 5 },
    ];

    store.getState().setAllies(next);

    expect(store.getState().allies).toEqual(next);
  });

  it("does not notify subscribers when URL sync repeats the same selections", () => {
    const first: AllySelection = { charCode: 10, weaponCode: 2 };
    const store = createSynergyDetailSelectionStore([first, null], {
      selectionSource: "direct_selection",
    });
    let notifications = 0;
    const unsubscribe = store.subscribe(() => {
      notifications += 1;
    });

    store.getState().setAllies([{ ...first }, null], "url_restore");

    expect(notifications).toBe(0);
    expect(store.getState().selectionSource).toBe("direct_selection");
    unsubscribe();
  });

  it("records whether the latest changed selection came from direct input or URL restore", () => {
    const store = createSynergyDetailSelectionStore([null, null]);
    const first: AllySelection = { charCode: 10, weaponCode: 2 };
    const second: AllySelection = { charCode: 20, weaponCode: 5 };

    store.getState().setAllies([first, null], "direct_selection");
    expect(store.getState().selectionSource).toBe("direct_selection");

    store.getState().setAllies([first, second], "url_restore");
    expect(store.getState().selectionSource).toBe("url_restore");
  });

  it("can disable funnel measurement for the inert home preview", () => {
    const store = createSynergyDetailSelectionStore([null, null], {
      analyticsEnabled: false,
    });

    expect(store.getState().analyticsEnabled).toBe(false);
  });
});
