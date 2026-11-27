"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

export function CompositionResultsSkeleton() {
  const t = useTranslations("synergyResults");

  return (
    <div role="status" className="flex flex-col gap-2">
      <div className="flex items-center gap-2 py-2">
        <Loader2 className="h-4 w-4 text-[var(--color-accent-foreground)]" aria-hidden="true" />
        <p className="text-sm font-medium text-[var(--color-foreground)]/82">{t("loading")}</p>
      </div>
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex items-center gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3"
        >
          <div className="h-6 w-6 shrink-0 rounded-full bg-[var(--color-surface-2)]" />
          <div className="flex gap-2">
            {[0, 1, 2].map((member) => (
              <div key={member} className="h-10 w-10 rounded-md bg-[var(--color-surface-2)]" />
            ))}
          </div>
          <div className="ml-auto flex min-w-0 gap-4">
            <div className="h-4 w-16 rounded bg-[var(--color-surface-2)]" />
            <div className="h-4 w-16 rounded bg-[var(--color-surface-2)]" />
          </div>
        </div>
      ))}
    </div>
  );
}
