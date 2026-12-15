"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import * as React from "react";
import {
  buildFallbackMap,
  getCharacterMiniWebpUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { getWeaponGroupImageUrl } from "@/features/character/lib/weaponMap";
import { useFocusCharWeapons } from "@/features/synergy/hooks/useFocusCharWeapons";
import { useL10n } from "@/shared/providers/L10nProvider";
import { WeaponIcon } from "@/shared/ui/WeaponIcon";

const fallbackMap = buildFallbackMap();
const VISIBLE_LIMIT = 7;

/** Step ① — 내가 할 수 있는 실험체(선택). 풀 요약 + 편집 진입점. */
export function SynergyPoolStepCard({ onEdit }: { onEdit: () => void }) {
  const t = useTranslations("synergyInteractive");
  const { l10n } = useL10n();
  const { focusCharWeapons } = useFocusCharWeapons();
  const [hydrated, setHydrated] = React.useState(false);
  React.useEffect(() => setHydrated(true), []);

  const pool = hydrated ? focusCharWeapons : [];
  const visible = pool.slice(0, VISIBLE_LIMIT);
  const overflow = pool.length - visible.length;

  return (
    <section
      className="synergy-step synergy-step--pool"
      data-state={pool.length > 0 ? "set" : "empty"}
      aria-labelledby="synergy-step-pool-title"
    >
      <header className="synergy-step__head">
        <span className="synergy-step__num" aria-hidden="true">
          1
        </span>
        <h2 id="synergy-step-pool-title" className="synergy-step__title">
          {t("stepPoolTitle")}
        </h2>
        <span className="synergy-step__tag">{t("stepOptional")}</span>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={onEdit}
          className="synergy-step__link"
          data-voc-action="synergy_detail_pool_edit"
        >
          {pool.length > 0 ? t("stepPoolEdit") : t("stepPoolSet")}
        </button>
      </header>

      {pool.length > 0 ? (
        <ul
          className="synergy-pool-avatars"
          aria-label={t("stepPoolCount", { count: pool.length })}
        >
          {visible.map((item) => {
            const name = resolveCharacterName(item.charCode, l10n, fallbackMap);
            const weaponUrl = item.weaponCode ? getWeaponGroupImageUrl(item.weaponCode) : null;
            return (
              <li
                key={`${item.charCode}:${item.weaponCode}`}
                className="synergy-pool-avatar"
                title={name}
              >
                <span className="synergy-pool-avatar__img">
                  <Image
                    src={getCharacterMiniWebpUrl(item.charCode)}
                    alt={name}
                    fill
                    sizes="36px"
                    className="object-cover"
                  />
                </span>
                {weaponUrl ? (
                  <span className="synergy-pool-avatar__weapon" aria-hidden="true">
                    <WeaponIcon src={weaponUrl} size={11} />
                  </span>
                ) : null}
              </li>
            );
          })}
          {overflow > 0 ? (
            <li className="synergy-pool-avatar synergy-pool-avatar--more">+{overflow}</li>
          ) : null}
        </ul>
      ) : (
        <p className="synergy-step__hint">{t("stepPoolEmpty")}</p>
      )}
    </section>
  );
}
