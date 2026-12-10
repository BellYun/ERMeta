import Image from "next/image";
import { useTranslations } from "next-intl";
import { memo, useMemo } from "react";
import { getCharacterMiniWebpUrl } from "@/features/character/lib/characterMap";
import { getWeaponGroupImageUrl } from "@/features/character/lib/weaponMap";
import type { TeamAssignment } from "@/features/synergy/lib/trioBuilder";
import { loadSnapshotCoreVariants } from "@/features/synergy/lib/trioCoreSnapshot";
import { groupTrioCoreVariants } from "@/features/synergy/lib/trioWeaponGrouping";
import { Link } from "@/i18n/navigation";
import { WeaponIcon } from "@/shared/ui/WeaponIcon";
import { ComboWeaponCard, type GroupedCombo } from "../synergy-detail/ComboWeaponCard";
import styles from "./TrioBuilder.module.css";

async function loadTraitVariants(group: GroupedCombo, signal?: AbortSignal) {
  const allies = [
    { charCode: group.character1, weaponCode: group.weaponType1 || null },
    { charCode: group.character2, weaponCode: group.weaponType2 || null },
  ];
  // The weapon bucket index already deduplicates raw trios across anchors.
  const variants = await Promise.all(
    group.traitVariants.map((variant) => loadSnapshotCoreVariants(variant, allies, signal))
  );
  const rows = variants.flat();
  return groupTrioCoreVariants(rows.length ? rows : group.traitVariants);
}

interface TrioBuilderResultCardProps {
  row: TeamAssignment;
  rank: number;
  getCharName: (code: number) => string;
  getWeaponName: (code: number) => string;
  getTraitName: (code: number) => string | null;
}

export const TrioBuilderResultCard = memo(function TrioBuilderResultCard({
  row,
  rank,
  getCharName,
  getWeaponName,
  getTraitName,
}: TrioBuilderResultCardProps) {
  const t = useTranslations("trioBuilder");
  const group = useMemo<GroupedCombo | null>(() => {
    if (!row.metrics) return null;
    const [a, b, c] = row.members;
    return {
      character1: a.charCode,
      character2: b.charCode,
      character3: c.charCode,
      weaponType1: a.weaponCode,
      weaponType2: b.weaponCode,
      weaponType3: c.weaponCode,
      ...row.metrics,
    };
  }, [row]);

  if (group) {
    return (
      <ComboWeaponCard
        group={group}
        rank={rank}
        selectedCharCodes={row.members.map((pick) => pick.charCode)}
        getCharName={getCharName}
        getWeaponName={getWeaponName}
        getTraitName={getTraitName}
        loadTraitVariants={loadTraitVariants}
        prefetchCharacterLinks={false}
      />
    );
  }

  return (
    <article className="composition-result-card">
      <div className="composition-result-card__summary grid items-center">
        <span className="composition-result-card__rank text-center text-xs font-bold text-[var(--studio-muted)]">
          {rank}
        </span>
        <div className="composition-result-card__tier min-w-0">
          <span className={`block ${styles.noData}`} title={t("noData")}>
            {t("noData")}
          </span>
        </div>
        <div className="composition-result-card__members flex flex-col">
          <div>
            {row.members.map(({ charCode, weaponCode }, index) => {
              const name = getCharName(charCode);
              const weapon = weaponCode ? getWeaponName(weaponCode) : "";
              const icon = getWeaponGroupImageUrl(weaponCode);
              return (
                <Link
                  key={charCode}
                  href={`/character/${charCode}${weaponCode ? `?weapon=${weaponCode}` : ""}`}
                  prefetch={false}
                  aria-label={`${"ABC"[index]} · ${name}${weapon ? ` · ${weapon}` : ""}`}
                  className="flex flex-col items-center gap-0.5"
                >
                  <div className="relative shrink-0">
                    <span className="relative block h-full w-full overflow-hidden rounded-md ring-1 ring-[var(--color-border)]">
                      <Image
                        src={getCharacterMiniWebpUrl(charCode)}
                        alt=""
                        fill
                        sizes="(max-width: 640px) 26px, 36px"
                        className="object-cover"
                      />
                    </span>
                    {icon && (
                      <span className="weapon-icon-backdrop absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full border sm:h-5 sm:w-5">
                        <WeaponIcon src={icon} size={16} />
                      </span>
                    )}
                  </div>
                  <span className="truncate text-center text-[var(--studio-ink)]">{name}</span>
                </Link>
              );
            })}
          </div>
        </div>
        <div
          className={`composition-result-card__metrics ${styles.noDataMetrics}`}
          aria-hidden="true"
        >
          <div>
            <span>—</span>
          </div>
          <div>
            <span>—</span>
          </div>
          <div>
            <span>—</span>
          </div>
          <div>
            <span>—</span>
          </div>
        </div>
      </div>
    </article>
  );
});
