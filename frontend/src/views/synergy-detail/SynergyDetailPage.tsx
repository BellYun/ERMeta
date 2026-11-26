import { Crosshair, Swords, Users2 } from "lucide-react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import {
  ADSENSE_SLOT_RESERVATIONS,
  ADSENSE_SLOTS,
  canRenderAdSlot,
} from "@/components/ads/adsenseConfig";
import { AdSlot } from "@/components/ads/AdSlot";
import { RecommendationNavigation } from "@/components/features/synergy/RecommendationNavigation";
import { SynergyDetailClient } from "@/components/features/synergy-detail/SynergyDetailClient";
import { getCharacterName } from "@/lib/characterMap";
import { BASE_URL } from "@/lib/siteMetadata";
import "./composition-studio.css";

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

function FlowStep({
  step,
  icon,
  label,
  sublabel,
}: {
  step: number;
  icon: ReactNode;
  label: string;
  sublabel: string;
}) {
  return (
    <li
      className="composition-studio__step"
      data-accent={step === 1 ? "true" : undefined}
      title={sublabel}
    >
      <span className="composition-studio__step-number">0{step}</span>
      <span className="composition-studio__step-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="composition-studio__step-label">{label}</span>
      <span className="composition-studio__step-hint">{sublabel}</span>
    </li>
  );
}

export default function SynergyDetailPage() {
  const t = useTranslations("synergyPage");

  return (
    <div className="page-shell composition-studio flex flex-col gap-5 lg:gap-6">
      <RecommendationNavigation active="pick" />
      <section className="composition-studio__intro">
        <header className="composition-studio__intro-heading">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="dashboard-kicker">{t("badge")}</span>
            <span className="text-xs text-[var(--color-muted-foreground)]">{t("dataNotice")}</span>
          </div>

          <h1 className="font-bold text-[var(--color-foreground)]">{t("title")}</h1>
          <p className="composition-studio__subtitle">{t("subtitle")}</p>
          <p className="composition-studio__description">{t("description")}</p>
        </header>

        <ol className="composition-studio__steps">
          <FlowStep
            step={1}
            icon={
              <Swords className="h-4 w-4 text-[var(--color-muted-foreground)]" strokeWidth={2.2} />
            }
            label={t("steps.pool.label")}
            sublabel={t("steps.pool.sublabel")}
          />
          <FlowStep
            step={2}
            icon={
              <Users2 className="h-4 w-4 text-[var(--color-muted-foreground)]" strokeWidth={2.2} />
            }
            label={t("steps.allies.label")}
            sublabel={t("steps.allies.sublabel")}
          />
          <FlowStep
            step={3}
            icon={
              <Crosshair
                className="h-4 w-4 text-[var(--color-muted-foreground)]"
                strokeWidth={2.2}
              />
            }
            label={t("steps.analysis.label")}
            sublabel={t("steps.analysis.sublabel")}
          />
        </ol>
      </section>

      {canRenderAdSlot(ADSENSE_SLOTS.synergyDetail) ? (
        <AdSlot
          slot={ADSENSE_SLOTS.synergyDetail}
          slotName="synergy_detail_top"
          className="dashboard-panel composition-studio__ad px-3 py-2.5 sm:px-4"
          reservation={ADSENSE_SLOT_RESERVATIONS.contentHorizontal}
        />
      ) : null}

      <SynergyDetailClient />
    </div>
  );
}
