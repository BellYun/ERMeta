import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import PatchDetailPage, {
  generateMetadata as generateBaseMetadata,
  generateStaticParams as generateBaseStaticParams,
} from "@/features/patches/components/PatchDetailPage";
import { PATCH_PAGE_LOCALES, isPatchPageLocale } from "@/i18n/routing";
import { localizeMetadata } from "@/shared/lib/routeMetadata";

interface LocalePageProps {
  params: Promise<{ locale: string; version: string }>;
}

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return generateBaseStaticParams().flatMap(({ version }) =>
    PATCH_PAGE_LOCALES.filter((locale) => isPatchPageLocale(locale, version)).map((locale) => ({
      locale,
      version,
    }))
  );
}

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale, version } = await params;

  if (!isPatchPageLocale(locale, version)) {
    notFound();
  }

  return localizeMetadata(
    await generateBaseMetadata({ params: Promise.resolve({ version }), locale }),
    `/patches/${version}`,
    locale
  );
}

export default async function LocalizedPatchDetailPage({ params }: LocalePageProps) {
  const { locale, version } = await params;

  if (!isPatchPageLocale(locale, version)) {
    notFound();
  }

  setRequestLocale(locale);

  return <PatchDetailPage params={Promise.resolve({ version })} locale={locale} />;
}
