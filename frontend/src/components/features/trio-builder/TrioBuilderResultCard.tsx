import Image from "next/image";
import { useTranslations } from "next-intl";
import { useL10n } from "@/components/L10nProvider";
import { WeaponIcon } from "@/components/ui/WeaponIcon";
import { Link } from "@/i18n/navigation";
import { getCharacterMiniWebpUrl, resolveCharacterName } from "@/lib/characterMap";
import type { TeamAssignment } from "@/lib/trioBuilder";
import { getWeaponGroupImageUrl, resolveWeaponName } from "@/lib/weaponMap";
import { getFallbackMap } from "../synergy/constants";
import styles from "./TrioBuilder.module.css";

export function TrioBuilderResultCard({ row, rank }: { row: TeamAssignment; rank: number }) {
  const t = useTranslations("trioBuilder");
  const { l10n } = useL10n();
  const metrics = row.metrics;
  const values = [
    {
      key: "winRate",
      label: t("winRate"),
      value: metrics ? `${metrics.winRate.toFixed(1)}%` : "—",
      emphasized: metrics != null && metrics.winRate >= 12.5,
    },
    {
      key: "averageRP",
      label: t("averageRP"),
      value: metrics ? `${metrics.averageRP > 0 ? "+" : ""}${metrics.averageRP.toFixed(2)}` : "—",
      rp: metrics
        ? metrics.averageRP > 0
          ? "positive"
          : metrics.averageRP < 0
            ? "negative"
            : "neutral"
        : undefined,
    },
    {
      key: "totalGames",
      label: t("totalGames"),
      value: metrics ? metrics.totalGames.toLocaleString() : "—",
    },
    {
      key: "averageRank",
      label: t("averageRank"),
      value: metrics ? metrics.averageRank.toFixed(2) : "—",
      emphasized: metrics != null && metrics.averageRank <= 3.5,
    },
  ];
  return (
    <article
      className={styles.resultCard}
      data-rank={rank <= 3 ? rank : undefined}
      data-testid="trio-assignment"
    >
      <div className={styles.resultSummary}>
        <span className={styles.rank}>{rank}</span>
        <div className={styles.resultMembers}>
          {row.members.map((pick, index) => {
            const name = resolveCharacterName(pick.charCode, l10n, getFallbackMap());
            const weapon = pick.weaponCode ? resolveWeaponName(pick.weaponCode, l10n) : "";
            const icon = getWeaponGroupImageUrl(pick.weaponCode);
            return (
              <Link
                key={index}
                href={`/character/${pick.charCode}${pick.weaponCode ? `?weapon=${pick.weaponCode}` : ""}`}
                prefetch={false}
                aria-label={`${["A", "B", "C"][index]} · ${name}${weapon ? ` · ${weapon}` : ""}`}
                className={styles.memberLink}
                title={`${name}${weapon ? ` · ${weapon}` : ""}`}
              >
                <div className={styles.memberPortrait}>
                  <span className={styles.memberImage}>
                    <Image src={getCharacterMiniWebpUrl(pick.charCode)} alt="" fill sizes="36px" />
                  </span>
                  {icon && (
                    <span className={`weapon-icon-backdrop ${styles.memberWeapon}`}>
                      <WeaponIcon src={icon} size={12} />
                    </span>
                  )}
                </div>
                <span className={styles.memberName}>{name}</span>
              </Link>
            );
          })}
        </div>
        {!metrics && <span className={styles.noData}>{t("noData")}</span>}
        <div className={styles.resultMetrics}>
          {values.map(({ key, label, value, emphasized, rp }) => (
            <div key={key}>
              <span>{label}</span>
              <span data-stat={key} data-metric-emphasis={emphasized || undefined} data-rp={rp}>
                {value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}
