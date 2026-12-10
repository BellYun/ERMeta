"use client";

import * as React from "react";
import {
  replaceTierFilterQuery,
  useTierFilterQuery,
} from "@/features/character/hooks/useTierFilterQuery";
import {
  type CharacterAnalysisTier,
  normalizeVisibleTier,
} from "@/features/character/lib/characterTier";
import { DEFAULT_HOME_TIER } from "@/features/home/lib/homeMetaShared";

interface FilterState {
  patch: string;
  tier: CharacterAnalysisTier;
  patches: string[];
  setPatch: (patch: string) => void;
  setTier: (tier: string) => void;
}

const FilterContext = React.createContext<FilterState | null>(null);

interface FilterProviderProps {
  initialPatches: string[];
  children: React.ReactNode;
}

export function FilterProvider({ initialPatches, children }: FilterProviderProps) {
  const [patch, setPatch] = React.useState(initialPatches[0] ?? "");
  const [selectedTier, setSelectedTier] = React.useState(DEFAULT_HOME_TIER);
  const requestedTier = useTierFilterQuery();
  const tier = requestedTier ?? selectedTier;
  const setTier = React.useCallback((value: string) => {
    const nextTier = normalizeVisibleTier(value);
    setSelectedTier(nextTier);
    replaceTierFilterQuery(nextTier);
  }, []);

  const value = React.useMemo(
    () => ({ patch, tier, patches: initialPatches, setPatch, setTier }),
    [patch, tier, initialPatches, setPatch, setTier]
  );

  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>;
}

export function useFilter(): FilterState {
  const ctx = React.useContext(FilterContext);
  if (!ctx) throw new Error("useFilter must be used within FilterProvider");
  return ctx;
}
