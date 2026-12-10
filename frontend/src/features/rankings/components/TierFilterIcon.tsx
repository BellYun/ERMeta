import Image from "next/image";
import { type CharacterAnalysisTier, TIER_ICON_SRC } from "@/features/character/lib/characterTier";

export function TierFilterIcon({ tier }: { tier: CharacterAnalysisTier }) {
  return (
    <Image
      src={TIER_ICON_SRC[tier]}
      alt=""
      aria-hidden="true"
      width={24}
      height={24}
      className="size-6 shrink-0 rounded-full object-cover ring-1 ring-[color-mix(in_srgb,var(--studio-ink)_18%,transparent)]"
      unoptimized
    />
  );
}
