import type { Tier } from "@/shared/lib/design-tokens";
import { cn } from "@/shared/lib/utils";

const tierStyles: Record<string, string> = {
  S: "border-[#fde047] bg-[#facc15] text-[#0f131d] shadow-[0_0_8px_rgba(250,204,21,0.35)]",
  "1": "border-[#fde047] bg-[#facc15] text-[#0f131d] shadow-[0_0_8px_rgba(250,204,21,0.35)]",
  "1티어": "border-[#fde047] bg-[#facc15] text-[#0f131d] shadow-[0_0_8px_rgba(250,204,21,0.35)]",

  A: "border-[#60a5fa] bg-[#3b82f6] text-white shadow-[0_0_6px_rgba(59,130,246,0.25)]",
  "2": "border-[#60a5fa] bg-[#3b82f6] text-white shadow-[0_0_6px_rgba(59,130,246,0.25)]",
  "2티어": "border-[#60a5fa] bg-[#3b82f6] text-white shadow-[0_0_6px_rgba(59,130,246,0.25)]",

  B: "border-[#34d399] bg-[#10b981] text-white shadow-[0_0_6px_rgba(16,185,129,0.2)]",
  "3": "border-[#34d399] bg-[#10b981] text-white shadow-[0_0_6px_rgba(16,185,129,0.2)]",
  "3티어": "border-[#34d399] bg-[#10b981] text-white shadow-[0_0_6px_rgba(16,185,129,0.2)]",

  C: "border-[#f59e0b] bg-[#d97706] text-white",
  "4": "border-[#f59e0b] bg-[#d97706] text-white",
  "4티어": "border-[#f59e0b] bg-[#d97706] text-white",

  D: "border-[#94a3b8] bg-[#64748b] text-slate-100",
  "5": "border-[#94a3b8] bg-[#64748b] text-slate-100",
  "5티어": "border-[#94a3b8] bg-[#64748b] text-slate-100",
};

export const TIER_DISPLAY_NAMES: Record<string, string> = {
  S: "1티어",
  A: "2티어",
  B: "3티어",
  C: "4티어",
  D: "5티어",
  "1": "1티어",
  "2": "2티어",
  "3": "3티어",
  "4": "4티어",
  "5": "5티어",
};

interface TierBadgeProps {
  tier: Tier | string;
  className?: string;
  /** 'number'일 경우 '1', '2' 등 숫자만, 'full'일 경우 '1티어', '2티어' */
  format?: "full" | "number" | "letter";
}

export function TierBadge({ tier, className, format = "full" }: TierBadgeProps) {
  const displayLabel =
    format === "number"
      ? (TIER_DISPLAY_NAMES[tier] || tier).replace("티어", "")
      : format === "letter"
        ? tier
        : TIER_DISPLAY_NAMES[tier] || tier;

  const tierLevel = (TIER_DISPLAY_NAMES[tier] || "").replace("티어", "") || undefined;

  return (
    <span
      data-tier-badge=""
      data-tier={tierLevel}
      className={cn(
        "inline-flex h-6 min-w-[34px] px-1.5 items-center justify-center rounded-[4px] border text-[11px] font-black tabular-nums leading-none select-none tracking-tight whitespace-nowrap",
        tierStyles[tier] || tierStyles.D,
        className
      )}
    >
      {displayLabel}
    </span>
  );
}
