import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import SynergyPage, {
  generateMetadata as generateBaseMetadata,
} from "@/features/synergy/components/SynergyPage";
import { isRouteLocale } from "@/i18n/routing";
import { localizeMetadata } from "@/shared/lib/routeMetadata";

interface LocalePageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;

  if (!isRouteLocale(locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return localizeMetadata(await generateBaseMetadata(), "/synergy", locale);
}

export default async function LocalizedSynergyPage({ params }: LocalePageProps) {
  const { locale } = await params;

  if (!isRouteLocale(locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <SynergyPage />;
}
