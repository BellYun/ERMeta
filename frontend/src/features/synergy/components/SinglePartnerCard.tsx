"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import {
  getCharacterMiniWebpUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { assignComboTier } from "@/features/character/lib/tierScoring";
import { getWeaponGroupImageUrl, resolveWeaponName } from "@/features/character/lib/weaponMap";
import { TierBadge } from "@/features/rankings/components/TierBadge";
import type { PickPartner } from "@/features/synergy/lib/pickPartnerStats";
import { Link } from "@/i18n/navigation";
import { cn } from "@/shared/lib/utils";
import { useL10n } from "@/shared/providers/L10nProvider";
import { WeaponIcon } from "@/shared/ui/WeaponIcon";
import { getFallbackMap } from "./constants";
import styles from "./SinglePartnerCard.module.css";

export function SinglePartnerCard({
  ally,
  partner,
  rank,
  inPool,
  onRecommendationClick,
}: {
  ally: { charCode: number; weaponCode: number | null };
  partner: PickPartner;
  rank: number;
  inPool: boolean;
  onRecommendationClick: () => void;
}) {
  const t = useTranslations("singlePartnerResults");
  const metricT = useTranslations("synergyComboCard");
  const resultsT = useTranslations("synergyResults");
  const { l10n } = useL10n();
  const members = [
    { characterCode: ally.charCode, weaponCode: ally.weaponCode, recommended: false },
    null,
    { characterCode: partner.characterCode, weaponCode: partner.weaponCode, recommended: true },
  ];
  return (
    <article
      data-testid="single-partner-card"
      data-focus-pool={inPool || undefined}
      className={`composition-result-card rounded-md border bg-[var(--color-surface)] transition-colors duration-150 hover:bg-[var(--color-surface-2)] motion-reduce:transition-none ${inPool ? "border-[var(--color-accent)] bg-[var(--color-accent-muted)]" : "border-[var(--color-border)]"}`}
    >
      <div className="composition-result-card__summary items-center">
        <span
          className={cn(
            "composition-result-card__rank text-center text-xs font-bold",
            rank === 1
              ? "text-[var(--color-accent-gold)]"
              : rank === 2
                ? "text-[var(--color-foreground)]"
                : "text-[var(--color-muted-foreground)]"
          )}
        >
          {rank}
        </span>
        {partner.totalGames >= 10 ? (
          <span className="composition-result-card__tier">
            <TierBadge
              tier={assignComboTier(partner)}
              className="h-5 min-w-7 px-1 text-[9px] sm:h-6 sm:min-w-8 sm:px-1.5"
            />
          </span>
        ) : (
          <span className="composition-result-card__tier inline-flex shrink-0">
            <span className="inline-flex h-5 min-w-7 items-center justify-center whitespace-nowrap rounded-md border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 px-1 text-[9px] font-bold text-[var(--color-warning)] sm:h-6 sm:min-w-8 sm:px-1.5">
              {metricT("smallSample")}
            </span>
          </span>
        )}
        <div className="composition-result-card__members">
          <div>
            {members.map((member, index) => {
              if (!member)
                return (
                  <div
                    key="unknown"
                    data-testid="unknown-teammate"
                    role="img"
                    aria-label={t("unknownAlly")}
                    className={`${styles.unknown} flex flex-col items-center justify-center gap-0.5 text-[var(--color-muted-foreground)]`}
                  >
                    <div
                      className={`${styles.portrait} flex shrink-0 items-center justify-center rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface-2)] text-lg font-semibold`}
                      aria-hidden="true"
                    >
                      ?
                    </div>
                    <span className="text-[10px] font-medium">{t("unknown")}</span>
                  </div>
                );
              const name = resolveCharacterName(member.characterCode, l10n, getFallbackMap());
              const weapon = member.weaponCode
                ? resolveWeaponName(member.weaponCode, l10n)
                : t("allWeapons");
              const icon = getWeaponGroupImageUrl(member.weaponCode);
              return (
                <Link
                  key={index}
                  href={`/character/${member.characterCode}${member.weaponCode ? `?weapon=${member.weaponCode}` : ""}`}
                  prefetch={false}
                  onClick={member.recommended ? onRecommendationClick : undefined}
                  aria-label={`${name} ${weapon}`}
                  data-recommended={member.recommended || undefined}
                  className="group/member flex flex-col items-center gap-0.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <span className="composition-result-card__member-label">
                    {t(member.recommended ? "recommended" : "selected")}
                  </span>
                  <div className="relative shrink-0">
                    <span
                      className={cn(
                        "relative block h-full w-full overflow-hidden rounded bg-[var(--color-border)]",
                        member.recommended
                          ? "ring-2 ring-[var(--color-accent-gold)]"
                          : "ring-1 ring-[var(--color-border)]"
                      )}
                    >
                      <Image
                        src={getCharacterMiniWebpUrl(member.characterCode)}
                        alt={name}
                        fill
                        sizes="(max-width: 480px) 26px, 32px"
                        className="object-cover"
                      />
                    </span>
                    {icon && (
                      <span className="weapon-icon-backdrop absolute -bottom-1 -right-1 z-10 grid h-4 w-4 place-items-center rounded-full border shadow-sm">
                        <WeaponIcon src={icon} size={16} className="h-3 w-3 object-contain" />
                      </span>
                    )}
                  </div>
                  <span
                    className={`truncate text-center text-[11px] font-bold ${member.recommended ? "text-[var(--color-accent-gold)]" : "text-[var(--color-foreground)]"}`}
                  >
                    {name}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
        {inPool && <span className="sr-only">{t("inPool")}</span>}
        <div className="composition-result-card__metrics">
          {[
            [metricT("winRate"), `${partner.winRate.toFixed(1)}%`],
            [
              resultsT("sort.averageRP"),
              `${partner.averageRP > 0 ? "+" : ""}${partner.averageRP.toFixed(2)}`,
            ],
            [metricT("games"), partner.totalGames.toLocaleString()],
            [metricT("averageRank"), partner.averageRank.toFixed(2)],
          ].map(([label, value], index) => (
            <div key={label}>
              <span>{label}</span>
              <span
                data-stat={index === 0 ? "win-rate" : index === 1 ? "rp" : undefined}
                data-rp={
                  index === 1
                    ? partner.averageRP > 0
                      ? "positive"
                      : partner.averageRP < 0
                        ? "negative"
                        : "neutral"
                    : undefined
                }
                data-metric-emphasis={
                  (index === 0 && partner.winRate >= 12.5) ||
                  (index === 3 && partner.averageRank <= 3.5) ||
                  undefined
                }
                className={cn(
                  index === 0 && partner.winRate >= 12.5 && "text-[var(--color-stat-up)]",
                  index === 1 && "tabular-nums",
                  index === 1 &&
                    (partner.averageRP > 0
                      ? "text-[var(--color-stat-up)]"
                      : partner.averageRP < 0
                        ? "text-[var(--color-danger)]"
                        : "text-[var(--color-muted-foreground)]")
                )}
              >
                {value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}
