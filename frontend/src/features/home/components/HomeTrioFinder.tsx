"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  buildFallbackMap,
  getCharacterMiniWebpUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { resolveWeaponName } from "@/features/character/lib/weaponMap";
import { useL10n } from "@/shared/providers/L10nProvider";
import styles from "./PatchHomePage.module.css";

const fallbackMap = buildFallbackMap();

export interface HomeTrioFinderPick {
  characterNum: number;
  bestWeapon: number;
}

/** Hero-side launcher: pick a popular ally and jump straight into the trio finder. */
export function HomeTrioFinder({
  synergyHref,
  picks,
}: {
  synergyHref: string;
  picks: readonly HomeTrioFinderPick[];
}) {
  const t = useTranslations("patchHome");
  const { l10n } = useL10n();

  return (
    <article className={`home-entry__team ${styles.finder}`} aria-labelledby="home-finder-title">
      <header className={styles.finderHeader}>
        <h2 id="home-finder-title">{t("chooseAlly")}</h2>
        <p>{t("chooseAllyHint")}</p>
      </header>

      {picks.length > 0 ? (
        <div className={styles.finderPicks}>
          <p className={styles.finderLabel}>{t("popularAllies")}</p>
          <ul className={styles.finderGrid}>
            {picks.map((pick) => {
              const name = resolveCharacterName(pick.characterNum, l10n, fallbackMap);
              const weapon = resolveWeaponName(pick.bestWeapon, l10n);
              const href = `${synergyHref}?ally1=${pick.characterNum}&w1=${pick.bestWeapon}`;
              return (
                <li key={`${pick.characterNum}:${pick.bestWeapon}`}>
                  <Link
                    className={styles.finderPick}
                    href={href}
                    aria-label={t("startWith", { name, weapon })}
                  >
                    <Image
                      src={getCharacterMiniWebpUrl(pick.characterNum)}
                      alt=""
                      width={36}
                      height={36}
                      className={styles.finderPortrait}
                    />
                    <span className={styles.finderPickText}>
                      <strong>{name}</strong>
                      <span>{weapon}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <Link className={styles.finderCta} href={synergyHref}>
        {t("welcomeTeamCta")} <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </article>
  );
}
