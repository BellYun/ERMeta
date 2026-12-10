import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { TrioBuilder } from "@/features/synergy/components/trio-builder/TrioBuilder";
import { isRouteLocale } from "@/i18n/routing";
import "@/features/synergy/components/composition-studio.css";

export const dynamic = "force-static";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isRouteLocale(locale)) notFound();
  const t = await getTranslations({ locale, namespace: "trioBuilder" });
  return { title: t("title"), description: t("description") };
}
export default async function TrioBuilderPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isRouteLocale(locale)) notFound();
  setRequestLocale(locale);
  return <TrioBuilder />;
}
