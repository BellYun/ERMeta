import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import TermsPage, { metadata as baseMetadata } from "@/features/legal/components/TermsPage";
import { isRouteLocale } from "@/i18n/routing";
import { localizeMetadata } from "@/shared/lib/routeMetadata";

interface LocalePageProps {
  params: Promise<{ locale: string }>;
}

export const dynamic = "force-static";

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;

  if (!isRouteLocale(locale)) {
    notFound();
  }

  return localizeMetadata(baseMetadata, "/terms", locale);
}

export default async function LocalizedTermsPage({ params }: LocalePageProps) {
  const { locale } = await params;

  if (!isRouteLocale(locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return <TermsPage locale={locale} />;
}
