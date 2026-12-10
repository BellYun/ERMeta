import Image from "next/image";
import type { ChangeType } from "@/data/10.1";
import { encodePublicAssetPath } from "@/features/character/components/shared/item-utils";
import { getTacticalSkillSetImagePath } from "@/features/character/lib/characterBuildChoices";
import { getItemImagePath } from "@/features/character/lib/itemImage";
import { hasTraitIcon } from "@/features/character/lib/traitCodes";
import { getWeaponGroupImageUrl } from "@/features/character/lib/weaponMap";
import { ChangeTypeBadgeStatic } from "@/features/patches/components/ChangeTypeBadgeStatic";
import type { ForecastCopy } from "@/features/patches/lib/forecastAnalysis";

const indirectIconPaths = {
  equipment: getItemImagePath,
  traits: (code: number) => (hasTraitIcon(code) ? `/TraitSkill/TraitSkillIcon_${code}.png` : null),
  skills: getTacticalSkillSetImagePath,
  weaponSkills: getWeaponGroupImageUrl,
} as const;

export type IndirectCategory = keyof typeof indirectIconPaths;

export interface IndirectItemDiff {
  readonly stat: string;
  readonly valueSummary: string;
  readonly changeType: ChangeType;
}

export interface IndirectGroupView {
  readonly category: IndirectCategory;
  readonly items: readonly {
    readonly code: number;
    readonly name: string;
    readonly diffs: readonly IndirectItemDiff[];
  }[];
}

function IndirectIcon({
  category,
  code,
  size = 28,
}: {
  category: IndirectCategory;
  code: number;
  size?: number;
}) {
  const path = indirectIconPaths[category](code);
  if (!path) return null;

  return (
    <span
      className="shrink-0 overflow-hidden rounded-md bg-[var(--color-surface-2)]"
      style={{ width: size, height: size }}
    >
      <Image
        src={encodePublicAssetPath(path)}
        alt=""
        width={size}
        height={size}
        className="game-icon-art h-full w-full object-contain"
        unoptimized
      />
    </span>
  );
}

/**
 * Shared Systems & Equipment summary used by both /patch-analysis/13.3 and /patches/13.3.
 */
export function IndirectSystemsSection({
  id,
  copy,
  groups,
  totalCount,
}: {
  id?: string;
  copy: ForecastCopy;
  groups: readonly IndirectGroupView[];
  totalCount: number;
}) {
  return (
    <section
      id={id}
      className="dashboard-panel min-w-0 scroll-mt-24 space-y-6 px-4 py-5 sm:px-6"
      aria-label={copy.indirect}
    >
      <div>
        <p className="dashboard-kicker">SYSTEMS &amp; EQUIPMENT</p>
        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight sm:text-xl">{copy.indirect}</h2>
          <span className="text-xs text-[var(--color-muted-foreground)]">{totalCount}</span>
        </div>
      </div>

      <div className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
        {groups
          .filter(({ category }) => category !== "equipment")
          .flatMap(({ category, items }) =>
            items.map((item) => (
              <div
                key={`${category}-${item.code}`}
                className="grid min-w-0 items-center gap-3 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <IndirectIcon category={category} code={item.code} size={40} />
                  <div className="min-w-0">
                    <p className="text-xs text-[var(--color-muted-foreground)]">{copy[category]}</p>
                    <h3 className="truncate text-sm font-semibold text-[var(--color-foreground)]">
                      {item.name}
                    </h3>
                  </div>
                </div>
                <ul className="space-y-1 text-sm">
                  {item.diffs.map((diff, idx) => (
                    <li
                      key={`${diff.stat}-${idx}`}
                      className="flex flex-wrap items-center gap-2 leading-6 [overflow-wrap:anywhere]"
                    >
                      <ChangeTypeBadgeStatic type={diff.changeType} label={copy[diff.changeType]} />
                      <span lang="ko" className="text-[var(--color-muted-foreground)]">
                        {diff.stat}
                      </span>
                      <span lang="ko" className="font-medium tabular-nums">
                        {diff.valueSummary}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
      </div>

      {groups
        .filter(({ category }) => category === "equipment")
        .map(({ category, items }) => (
          <div key={category} className="space-y-4 border-t border-[var(--color-border)] pt-5">
            <div>
              <p className="dashboard-kicker">EQUIPMENT</p>
              <h3 className="mt-1.5 text-lg font-bold tracking-tight">
                {copy[category]} ({items.length})
              </h3>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[repeat(3,minmax(0,1fr))]">
              {items.map((item) => (
                <article
                  key={item.code}
                  className="min-w-0 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <IndirectIcon category={category} code={item.code} size={48} />
                    <div className="min-w-0">
                      <h4 className="truncate text-sm font-bold text-[var(--color-foreground)]">
                        {item.name}
                      </h4>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.diffs.map((diff, idx) => (
                          <ChangeTypeBadgeStatic
                            key={`${diff.changeType}-${idx}`}
                            type={diff.changeType}
                            label={copy[diff.changeType]}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1.5 text-xs leading-5 [overflow-wrap:anywhere]">
                    {item.diffs.map((diff, idx) => (
                      <li key={`${diff.stat}-${idx}`}>
                        <span lang="ko" className="text-[var(--color-muted-foreground)]">
                          {diff.stat}
                        </span>{" "}
                        <strong lang="ko" className="font-semibold tabular-nums">
                          {diff.valueSummary}
                        </strong>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        ))}
    </section>
  );
}
