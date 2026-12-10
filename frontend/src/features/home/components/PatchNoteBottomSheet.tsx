"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { createPortal } from "react-dom";
import type { CharacterPatchNote } from "@/data/patch-notes";
import type { HoneyPickData } from "@/features/home/lib/honeyPicks";
import { useFocusTrap } from "@/shared/hooks/useFocusTrap";
import { cn } from "@/shared/lib/utils";
import { CHANGE_LABEL } from "./HoneyPicksSection";

interface PatchNoteBottomSheetProps {
  pick: HoneyPickData;
  patchNote: CharacterPatchNote;
  changeLabel: { text: string; color: string } | null;
  characterName: string;
  onClose: () => void;
  onNavigate: () => void;
}

export function PatchNoteBottomSheet({
  pick,
  patchNote,
  changeLabel,
  characterName,
  onClose,
  onNavigate,
}: PatchNoteBottomSheetProps) {
  const sheetRef = useFocusTrap<HTMLDivElement>({ active: true, onClose });
  const titleId = React.useId();
  const t = useTranslations("honeyPicks");
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const sheet = (
    <div className="fixed inset-0 z-[2147483647] sm:hidden" onClick={onClose}>
      {/* 어두운 배경 */}
      <div className="absolute inset-0 bg-black/70" />

      {/* 바텀시트 */}
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="absolute inset-x-0 bottom-0 flex max-h-[calc(70vh-env(safe-area-inset-bottom))] flex-col rounded-t-lg border-t border-[var(--color-border)]/60 bg-[var(--color-surface)] pb-[env(safe-area-inset-bottom)] focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 핸들 */}
        <div className="flex justify-center pt-3 pb-2">
          <div className="h-1 w-10 rounded-full bg-[var(--color-border)]" />
        </div>

        {/* 헤더 */}
        <div className="flex items-center justify-between px-4 pb-3 border-b border-[var(--color-border)]/40">
          <div className="flex items-center gap-2">
            <span id={titleId} className="text-sm font-bold text-[var(--color-foreground)]">
              {characterName}
            </span>
            {changeLabel && (
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-bold border",
                  changeLabel.color
                )}
              >
                {changeLabel.text}
              </span>
            )}
            <span className="text-[11px] text-[var(--color-muted-foreground)]">
              {t("patch", { patch: patchNote.patch })}
            </span>
          </div>
          <button
            type="button"
            aria-label={t("close")}
            onClick={onClose}
            className="text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] text-lg leading-none p-1"
          >
            ✕
          </button>
        </div>

        {/* 변경사항 */}
        <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2.5">
          {patchNote.changes.map((change, ci) => {
            const label = CHANGE_LABEL[change.changeType];
            return (
              <div key={ci} className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn("rounded px-1.5 py-0.5 text-[9px] font-bold border", label.color)}
                  >
                    {label.text}
                  </span>
                  <span className="text-xs font-medium text-[var(--color-foreground)]">
                    {change.target}
                  </span>
                </div>
                {change.valueSummary && (
                  <p className="text-[11px] text-[var(--color-muted-foreground)] pl-1 leading-relaxed">
                    {change.valueSummary}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* 델타 요약 + 상세 분석 버튼 */}
        <div className="px-4 py-3 border-t border-[var(--color-border)]/40">
          <div className="flex items-center gap-4 mb-3">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[var(--color-muted-foreground)]">{t("stats.winRate")}</span>
              <span className="font-semibold text-green-400">+{pick.winRateDelta.toFixed(1)}%</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[var(--color-muted-foreground)]">{t("stats.rp")}</span>
              <span
                className={cn(
                  "font-semibold",
                  pick.averageRPDelta >= 0 ? "text-green-400" : "text-red-400"
                )}
              >
                {pick.averageRPDelta >= 0 ? "+" : ""}
                {pick.averageRPDelta.toFixed(1)}
              </span>
            </div>
          </div>
          <button
            onClick={onNavigate}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] py-2.5 text-sm font-semibold text-[var(--color-foreground)] hover:border-[var(--color-border-light)] hover:bg-[var(--color-surface-2)]"
          >
            {t("detailAnalysis")}
          </button>
        </div>
      </div>
    </div>
  );

  if (!mounted) return null;

  return createPortal(sheet, document.body);
}
