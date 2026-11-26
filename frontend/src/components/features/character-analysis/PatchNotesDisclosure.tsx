"use client";

import { ChevronDown } from "lucide-react";
import { useLocale } from "next-intl";
import * as React from "react";
import { cn } from "@/lib/utils";
import styles from "./CharacterAnalysis.module.css";

const LABELS: Record<string, [string, string]> = {
  ko: ["더보기", "접기"],
  en: ["Show more", "Show less"],
  ja: ["もっと見る", "閉じる"],
  "zh-Hans": ["显示更多", "收起"],
  "zh-Hant": ["顯示更多", "收起"],
};

interface VisibleLayout {
  clipHeight: number | null;
  hasMore: boolean;
}

export function PatchNotesDisclosure({
  comparisonRef,
  children,
}: {
  comparisonRef: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  const locale = useLocale();
  const [more, less] = LABELS[locale] ?? LABELS.en;
  const contentRef = React.useRef<HTMLDivElement>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const actionsRef = React.useRef<HTMLDivElement>(null);
  const id = React.useId();
  const [expanded, setExpanded] = React.useState(false);
  const [layout, setLayout] = React.useState<VisibleLayout>({ clipHeight: null, hasMore: false });

  React.useLayoutEffect(() => {
    const comparison = comparisonRef.current;
    const content = contentRef.current;
    const root = rootRef.current;
    if (!comparison || !content || !root) return;
    const measure = () => {
      const available = Math.floor(comparison.getBoundingClientRect().height);
      if (available <= 0) return;
      const cards = Array.from(content.querySelectorAll<HTMLElement>("[data-patch-history-card]"));
      const contentBounds = content.getBoundingClientRect();
      const hasOverflow = cards.length > 0 && contentBounds.height > available;
      if (!hasOverflow) {
        for (const card of cards) {
          card.inert = false;
          card.removeAttribute("aria-hidden");
        }
        setLayout((current) =>
          current.clipHeight === null && !current.hasMore
            ? current
            : { clipHeight: null, hasMore: false }
        );
        return;
      }

      const gap = parseFloat(getComputedStyle(root).rowGap) || 0;
      const actionsHeight = actionsRef.current?.getBoundingClientRect().height || 44;
      const contentLimit = Math.max(0, available - actionsHeight - gap);
      const contentTop = contentBounds.top;
      let clipHeight = contentLimit;
      let visibleCount = 0;

      for (const card of cards) {
        const cardBottom = card.getBoundingClientRect().bottom - contentTop;
        if (cardBottom > contentLimit) break;
        clipHeight = cardBottom;
        visibleCount += 1;
      }

      cards.forEach((card, index) => {
        const hidden = !expanded && index >= Math.max(1, visibleCount);
        card.inert = hidden;
        if (hidden) card.setAttribute("aria-hidden", "true");
        else card.removeAttribute("aria-hidden");
      });

      const next: VisibleLayout =
        visibleCount === cards.length
          ? { clipHeight: null, hasMore: false }
          : { clipHeight: Math.ceil(clipHeight), hasMore: true };
      setLayout((current) =>
        current.clipHeight === next.clipHeight && current.hasMore === next.hasMore
          ? current
          : next
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(comparison);
    observer.observe(content);
    if (actionsRef.current) observer.observe(actionsRef.current);
    // Suspense 콘텐츠가 같은 높이로 교체되어도 카드 경계를 다시 측정한다.
    const mutations = new MutationObserver(measure);
    mutations.observe(content, { childList: true, subtree: true, characterData: true });
    measure();
    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, [comparisonRef, expanded, layout.hasMore]);

  return (
    <div ref={rootRef} className="patch-notes-disclosure">
      <div
        id={id}
        className="patch-notes-disclosure__viewport"
        data-clipped={(!expanded && layout.clipHeight != null) || undefined}
        style={!expanded && layout.clipHeight != null ? { height: layout.clipHeight } : undefined}
      >
        <div ref={contentRef}>{children}</div>
      </div>
      {layout.hasMore ? (
        <div ref={actionsRef} className="patch-notes-disclosure__actions">
          <button
            type="button"
            className={cn(styles.studioMore, styles.patchHistoryMore)}
            aria-controls={id}
            aria-expanded={expanded}
            onClick={() => {
              if (expanded && (rootRef.current?.getBoundingClientRect().top ?? 0) < 0) {
                rootRef.current?.scrollIntoView({ block: "start" });
              }
              setExpanded((current) => !current);
            }}
          >
            {expanded ? less : more}
            <ChevronDown size={14} aria-hidden="true" className={expanded ? "rotate-180" : ""} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
