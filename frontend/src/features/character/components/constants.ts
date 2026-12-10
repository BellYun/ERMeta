import { TrendingUp, TrendingDown, RefreshCw } from "lucide-react";
import * as React from "react";
import type { ChangeType } from "@/data/patch-notes";

export { CHARACTER_CODES } from "@/features/character/lib/characterMap";

export const CHANGE_TYPE_CONFIG = {
  buff: {
    labelKey: "buff",
    colorClass: "text-[var(--color-stat-up)]",
    bgClass: "bg-[var(--color-surface)] border-[var(--color-border)]",
    Icon: TrendingUp,
  },
  nerf: {
    labelKey: "nerf",
    colorClass: "text-[var(--color-danger)]",
    bgClass: "bg-[var(--color-surface)] border-[var(--color-border)]",
    Icon: TrendingDown,
  },
  rework: {
    labelKey: "rework",
    colorClass: "text-[var(--color-foreground)]",
    bgClass: "bg-[var(--color-surface)] border-[var(--color-border)]",
    Icon: RefreshCw,
  },
} satisfies Record<
  ChangeType,
  {
    labelKey: "buff" | "nerf" | "rework";
    colorClass: string;
    bgClass: string;
    Icon: React.FC<{ className?: string }>;
  }
>;
