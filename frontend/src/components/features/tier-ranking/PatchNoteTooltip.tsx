"use client";

import { useTranslations } from "next-intl";
import type { CharacterPatchNote } from "@/data/patch-notes";
import { cn } from "@/lib/utils";

export function PatchNoteTooltip({ patchNote }: { patchNote: CharacterPatchNote }) {
  const t = useTranslations("tierRanking");

  const changeTypeLabel = (type: string): { text: string; color: string } => {
    if (type === "buff")
      return {
        text: "버프",
        color:
          "text-[var(--color-stat-up)] bg-[var(--color-stat-up)]/10 border-[var(--color-stat-up)]/30",
      };
    if (type === "nerf")
      return {
        text: "너프",
        color:
          "text-[var(--color-stat-down)] bg-[var(--color-stat-down)]/10 border-[var(--color-stat-down)]/30",
      };
    return {
      text: "조정",
      color:
        "text-[var(--color-accent-foreground)] bg-[var(--color-accent)]/10 border-[var(--color-accent-foreground)]/30",
    };
  };

  return (
    <div
      className="pointer-events-auto col-span-full relative mt-1 min-w-0 w-auto rounded-lg border border-[var(--studio-rule)] bg-[var(--studio-surface)] p-3 shadow-xl sm:absolute sm:top-full sm:z-50 sm:pointer-events-none sm:left-0 sm:right-auto sm:w-96 sm:p-4 backdrop-blur-md"
      onClick={(e) => e.stopPropagation()}
    >
      <p className="text-xs font-semibold text-[var(--studio-muted)] mb-3">
        {t("patchNoteTitle", { patch: patchNote.patch })}
      </p>
      <div className="flex flex-col gap-3">
        {patchNote.changes.map((change, i) => {
          const { text, color } = changeTypeLabel(change.changeType);
          return (
            <div key={i} className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold border", color)}>
                  {text}
                </span>
                <span className="text-xs font-bold text-[var(--studio-ink)]">
                  {change.target}
                </span>
              </div>
              {change.valueSummary && (
                <p className="text-[11px] text-[var(--studio-muted)] pl-1 break-words">
                  {change.valueSummary}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
