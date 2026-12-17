"use client";

import { Loader2 } from "lucide-react";
import { Suspense, useCallback, useState, type ReactNode } from "react";

export function DeferredViewportSection({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const observe = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      setReady(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setReady(true);
      },
      { rootMargin: "300px 0px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fallback = (
    <div
      ref={ready ? undefined : observe}
      className="flex min-h-80 items-center justify-center py-16"
      role="status"
    >
      <Loader2 className="h-6 w-6 text-[var(--color-muted-foreground)]" />
    </div>
  );
  return ready ? <Suspense fallback={fallback}>{children}</Suspense> : fallback;
}
