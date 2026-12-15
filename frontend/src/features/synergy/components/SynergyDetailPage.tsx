import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import {
  ADSENSE_SLOT_RESERVATIONS,
  ADSENSE_SLOTS,
  canRenderAdSlot,
} from "@/features/ads/components/adsenseConfig";
import { AdSlot } from "@/features/ads/components/AdSlot";
import { getCharacterName } from "@/features/character/lib/characterMap";
import { RecommendationNavigation } from "@/features/synergy/components/RecommendationNavigation";
import { SynergyDetailClient } from "@/features/synergy/components/synergy-detail/SynergyDetailClient";
import { BASE_URL } from "@/shared/lib/siteMetadata";
import "./composition-studio.css";
import "./synergy-redesign.css";

interface SynergyDetailMetadataOptions {
  ally1?: number | null;
  ally2?: number | null;
  pathname?: string;
}

export async function generateMetadata({
  ally1 = null,
  ally2 = null,
  pathname = "/synergy-detail",
}: SynergyDetailMetadataOptions = {}): Promise<Metadata> {
  const t = await getTranslations("synergyDetailMetadata");

  const name1 = ally1 ? getCharacterName(ally1) : null;
  const name2 = ally2 ? getCharacterName(ally2) : null;

  const headline =
    name1 && name2
      ? t("headlinePair", { name1, name2 })
      : name1
        ? t("headlineSingle", { name1 })
        : t("headlineFallback");

  const description =
    name1 && name2
      ? t("descriptionPair", { name1, name2 })
      : name1
        ? t("descriptionSingle", { name1 })
        : t("descriptionFallback");

  const ogQuery = new URLSearchParams();
  if (ally1) ogQuery.set("ally1", String(ally1));
  if (ally2) ogQuery.set("ally2", String(ally2));
  const ogImageUrl = `/synergy-detail/opengraph-image${ogQuery.size ? `?${ogQuery.toString()}` : ""}`;

  return {
    metadataBase: new URL(BASE_URL),
    title: t("title", { headline }),
    description,
    keywords: [
      t("keywords.brand"),
      t("keywords.app"),
      t("keywords.synergy"),
      t("keywords.weapon"),
      t("keywords.trait"),
      t("keywords.detail"),
      ...(name1 ? [t("keywords.character", { name: name1 })] : []),
      ...(name2 ? [t("keywords.character", { name: name2 })] : []),
    ],
    openGraph: {
      title: t("socialTitle", { headline }),
      description,
      url: pathname,
      images: [{ url: ogImageUrl, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: t("socialTitle", { headline }),
      description,
      images: [ogImageUrl],
    },
    alternates: { canonical: pathname },
  };
}

export default function SynergyDetailPage() {
  const t = useTranslations("synergyPage");

  return (
    <div className="page-shell composition-studio synergy-redesign flex flex-col">
      <RecommendationNavigation active="pick" />
      <header className="synergy-head">
        <div className="synergy-head__text">
          <h1 className="synergy-head__title">{t("pageTitle")}</h1>
          <p className="synergy-head__lead">{t("pageLead")}</p>
        </div>
        <p className="synergy-head__meta">{t("dataNotice")}</p>
      </header>

      <SynergyDetailClient />

      {canRenderAdSlot(ADSENSE_SLOTS.synergyDetail) ? (
        <AdSlot
          slot={ADSENSE_SLOTS.synergyDetail}
          slotName="synergy_detail_top"
          className="dashboard-panel composition-studio__ad px-3 py-2.5 sm:px-4"
          reservation={ADSENSE_SLOT_RESERVATIONS.contentHorizontal}
        />
      ) : null}
    </div>
  );
}
