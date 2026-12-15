"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import type { ChangeType } from "@/data/patch-notes";
import { matchesChosungSearch } from "@/features/synergy/components/utils";
import { useRouter } from "@/i18n/navigation";
import styles from "./PatchNotes.module.css";

export function PatchVersionSelect({
  versions,
  current,
  label,
}: {
  versions: string[];
  current: string;
  label: string;
}) {
  const router = useRouter();
  return (
    <label className="flex min-w-0 items-center gap-2 text-sm text-[var(--color-muted-foreground)]">
      <span className="sr-only">{label}</span>
      <select
        value={current}
        onChange={(event) => router.push(`/patches/${event.target.value}`)}
        className="min-h-11 min-w-0 flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-foreground)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] sm:max-w-60"
      >
        {versions.map((version) => (
          <option key={version} value={version}>
            {version}
          </option>
        ))}
      </select>
    </label>
  );
}

type Filter = "all" | ChangeType;

const MARK: Record<ChangeType, string> = { buff: "▲", nerf: "▼", rework: "◆" };

export interface PatchNotesBrowserEntry {
  code: number;
  name: string;
  portrait: string;
  types: ChangeType[];
  groupType: ChangeType;
  changeCount: number;
  content: ReactNode;
}

export function PatchNotesBrowser({
  entries,
  labels,
  midContent,
}: {
  entries: PatchNotesBrowserEntry[];
  labels: Record<Filter | "search" | "empty" | "reset" | "index", string>;
  midContent?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const trimmed = query.trim();
  const visible = entries.filter(
    (entry) =>
      (!trimmed || matchesChosungSearch(entry.name, trimmed)) &&
      (filter === "all" || entry.types.includes(filter))
  );
  const renderedEntries = visible.map((entry) => <div key={entry.code}>{entry.content}</div>);
  if (midContent && renderedEntries.length > 0) {
    renderedEntries.splice(
      Math.min(3, renderedEntries.length),
      0,
      <div key="patch-mid-content-ad">{midContent}</div>
    );
  }

  return (
    <section className={styles.browser}>
      <aside className={`${styles.card} ${styles.index}`} aria-label={labels.index}>
        <label className={styles.search}>
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={labels.search}
            placeholder={labels.search}
          />
        </label>
        <div role="group" aria-label={labels.all} className={styles.segment}>
          {(["all", "buff", "nerf", "rework"] as const).map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={filter === type}
              data-tone={type === "all" ? undefined : type}
              onClick={() => setFilter(type)}
            >
              {labels[type]}
              <span className={styles.segmentCount}>
                {entries.filter((entry) => type === "all" || entry.types.includes(type)).length}
              </span>
            </button>
          ))}
        </div>
        <ol className={styles.indexList}>
          {visible.map((entry) => (
            <li key={entry.code}>
              <a href={`#character-${entry.code}`}>
                <span
                  className={styles.portrait}
                  style={{ width: 24, height: 24, borderRadius: 6 }}
                >
                  <Image src={entry.portrait} alt="" fill sizes="24px" className="object-cover" />
                </span>
                <span className={styles.indexName}>{entry.name}</span>
                <span
                  className={`${styles.indexMark} ${styles.toneText}`}
                  data-tone={entry.groupType}
                  aria-label={labels[entry.groupType]}
                >
                  {MARK[entry.groupType]}
                </span>
                <span className={`${styles.indexCount} ${styles.num}`}>{entry.changeCount}</span>
              </a>
            </li>
          ))}
        </ol>
      </aside>

      <div className={styles.cards}>
        {renderedEntries}
        {visible.length === 0 && (
          <div role="status" className={styles.empty}>
            <p>{labels.empty}</p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              {labels.reset}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
