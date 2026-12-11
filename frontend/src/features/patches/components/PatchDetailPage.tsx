/* Hallmark · genre: modern-minimal · macrostructure: Editorial change log + anchored roster · design-system: design.md · designed-as-app
 * pre-emit critique: P5 H5 E5 S5 R5 V5
 */
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { PATCH_12_4_BALANCE_CONTEXT, PATCH_12_4_SOURCE } from "@/data/12.4-balance-context";
import { PATCH_12_5_BALANCE_CONTEXT, PATCH_12_5_SOURCE } from "@/data/12.5-balance-context";
import { PATCH_13_3_INTENT } from "@/data/13.3";
import { hasPatchChangeLocalization, localizePatchNotes } from "@/data/patch-note-localization";
import { getAllPatchVersions, getNotesByPatch, getPatchSummary } from "@/data/patch-notes";
import { SiteContentAd } from "@/features/ads/components/SiteContentAd";
import {
  buildFallbackMap,
  getCharacterMiniWebpUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { ChangeTypeBadgeStatic } from "@/features/patches/components/ChangeTypeBadgeStatic";
import { Patch126Intro, Patch126Extras } from "@/features/patches/components/Patch126Overview";
import { Patch127Intro, Patch127Extras } from "@/features/patches/components/Patch127Overview";
import { Patch133Overview, Patch133Extras } from "@/features/patches/components/Patch133Overview";
import {
  PatchNotesBrowser,
  PatchVersionSelect,
} from "@/features/patches/components/PatchNotesBrowser";
import { getForecastCopy } from "@/features/patches/lib/forecastAnalysis";
import { FORECAST_PATCH_VERSION } from "@/features/patches/lib/publicPatchVersion";
import { Link } from "@/i18n/navigation";
import { patchDataLanguage, isRouteLocale, type RouteLocale } from "@/i18n/routing";
import { loadL10nMap } from "@/shared/lib/serverL10n";
import { getStaticTranslator } from "@/shared/lib/staticIntl";

export const dynamicParams = false;

interface ValuePart {
  text: string;
  changed: boolean;
}

function splitChangedValueParts(before: string, after: string): ValuePart[] {
  const beforeNumbers = Array.from(before.matchAll(/-?\d+(?:\.\d+)?%?/g), (match) => match[0]);
  const afterNumbers = Array.from(after.matchAll(/-?\d+(?:\.\d+)?%?/g));

  if (beforeNumbers.length !== afterNumbers.length) {
    return [{ text: after, changed: true }];
  }

  const parts: ValuePart[] = [];
  let cursor = 0;
  let hasChangedNumber = false;

  afterNumbers.forEach((match, index) => {
    const start = match.index ?? cursor;
    if (start > cursor) {
      parts.push({ text: after.slice(cursor, start), changed: false });
    }

    const changed = match[0] !== beforeNumbers[index];
    hasChangedNumber ||= changed;
    parts.push({ text: match[0], changed });
    cursor = start + match[0].length;
  });

  if (cursor < after.length) {
    parts.push({ text: after.slice(cursor), changed: false });
  }

  if (!hasChangedNumber && before !== after) {
    return [{ text: after, changed: true }];
  }

  return parts;
}

function PatchValueSummary({
  value,
  changeType,
}: {
  value: string;
  changeType: "buff" | "nerf" | "rework";
}) {
  const arrowIndex = value.indexOf("→");
  if (arrowIndex < 0) return <>{value}</>;

  const before = value.slice(0, arrowIndex).trim();
  const after = value.slice(arrowIndex + 1).trim();
  const changedParts = splitChangedValueParts(before, after);
  const highlightClass =
    changeType === "buff"
      ? "bg-[color-mix(in_srgb,var(--color-stat-up)_12%,transparent)] text-[var(--color-stat-up)]"
      : changeType === "nerf"
        ? "bg-[color-mix(in_srgb,var(--color-stat-down)_12%,transparent)] text-[var(--color-stat-down)]"
        : "bg-[var(--color-accent-muted)] text-[var(--color-accent-foreground)]";

  return (
    <>
      <span className="text-[var(--color-muted-foreground)]">{before}</span>
      <span className="mx-1.5 text-[var(--color-muted-foreground)]">→</span>
      {changedParts.map((part, index) =>
        part.changed ? (
          <span
            key={`${part.text}-${index}`}
            data-patch-value-change
            className={`rounded-sm px-0.5 font-bold ${highlightClass}`}
          >
            {part.text}
          </span>
        ) : (
          <span key={`${part.text}-${index}`}>{part.text}</span>
        )
      )}
    </>
  );
}

export function generateStaticParams() {
  return getAllPatchVersions().map((version) => ({ version }));
}

interface PageProps {
  params: Promise<{ version: string }>;
  locale?: RouteLocale;
}

export async function generateMetadata({ params, locale = "ko" }: PageProps): Promise<Metadata> {
  const { version } = await params;
  if (!getAllPatchVersions().includes(version)) return {};

  const t = await getStaticTranslator("patches", patchDataLanguage(locale));
  const summary = getPatchSummary(version);
  const title = t("detailTitle", { patch: version });
  const description = t("detailDescription", {
    patch: version,
    count: summary.characterCount,
    buffs: summary.buffs,
    nerfs: summary.nerfs,
  });

  return {
    title,
    description,
    alternates: { canonical: `/patches/${version}` },
    openGraph: { title, description, type: "article" },
    robots: { index: true, follow: true },
  };
}

export default async function PatchDetailPage({ params, locale = "ko" }: PageProps) {
  const { version } = await params;
  const versions = getAllPatchVersions();
  if (!versions.includes(version)) notFound();

  const language = patchDataLanguage(locale);
  const [t, tPatch, forecastCopy] = await Promise.all([
    getStaticTranslator("patches", language),
    getStaticTranslator("characterPatch", language),
    version === FORECAST_PATCH_VERSION ? getForecastCopy(locale) : null,
  ]);
  const summary = getPatchSummary(version);
  const notes = localizePatchNotes(getNotesByPatch(version), locale);
  const showDetailedPatchNotes =
    !!forecastCopy || locale === "ko" || hasPatchChangeLocalization(version, locale);
  const l10n = loadL10nMap(language);
  const fallbackMap = buildFallbackMap();
  const nameCollator = new Intl.Collator(locale, { usage: "sort" });
  const currentVersionIndex = versions.indexOf(version);
  const newerVersion = currentVersionIndex > 0 ? versions[currentVersionIndex - 1] : null;
  const olderVersion = versions[currentVersionIndex + 1] ?? null;
  const displayNotes = notes
    .map((note) => {
      const changeTypes = Array.from(new Set(note.changes.map((change) => change.changeType)));
      const hasBuff = changeTypes.includes("buff");
      const hasNerf = changeTypes.includes("nerf");
      const groupType =
        changeTypes.includes("rework") || (hasBuff && hasNerf)
          ? "rework"
          : hasBuff
            ? "buff"
            : "nerf";

      return {
        ...note,
        name: resolveCharacterName(note.characterCode, l10n, fallbackMap),
        portrait: getCharacterMiniWebpUrl(note.characterCode),
        changeTypes,
        groupType,
      };
    })
    .sort((a, b) => nameCollator.compare(a.name, b.name) || a.characterCode - b.characterCode);

  const labels = forecastCopy
    ? {
        all: forecastCopy.all,
        buff: forecastCopy.buff,
        nerf: forecastCopy.nerf,
        rework: forecastCopy.rework,
        search: forecastCopy.characterSearch,
        empty: forecastCopy.empty,
        reset: forecastCopy.reset,
      }
    : locale === "ko"
      ? {
          all: "전체",
          buff: "상향",
          nerf: "하향",
          rework: "조정",
          search: "실험체 이름 검색",
          empty: "해당하는 변경 내역이 없습니다.",
          reset: "검색 초기화",
        }
      : locale === "ja"
        ? {
            all: "すべて",
            buff: "強化",
            nerf: "弱体化",
            rework: "調整",
            search: "キャラクターを検索",
            empty: "該当する変更はありません。",
            reset: "検索をリセット",
          }
        : {
            all: "All",
            buff: "Buffs",
            nerf: "Nerfs",
            rework: "Adjustments",
            search: "Search characters",
            empty: "No matching changes.",
            reset: "Clear search",
          };
  return (
    <div className="page-shell flex min-w-0 flex-col gap-6">
      <SiteContentAd />
      <header className="min-w-0">
        <Link
          locale={isRouteLocale(locale) ? undefined : "en"}
          href="/patches"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
        >
          <ArrowLeft size={14} />
          {t("breadcrumb")}
        </Link>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight text-[var(--color-foreground)]">
            {t("detailHeading", { patch: version })}
          </h1>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            {t("characterCount", { count: summary.characterCount })} ·{" "}
            {t("totalChanges", { count: summary.totalChanges })}
          </p>
        </div>
      </header>
      <PatchVersionSelect
        versions={versions}
        current={version}
        label={locale === "ko" ? "패치 선택" : t("breadcrumb")}
      />
      {forecastCopy && <Patch133Overview copy={forecastCopy} locale={locale} />}
      {version === "12.6" && locale === "ko" ? <Patch126Intro /> : null}
      {version === "12.7" && locale === "ko" ? <Patch127Intro /> : null}
      <PatchNotesBrowser
        key={version}
        labels={labels}
        entries={displayNotes.map((note) => ({
          code: note.characterCode,
          name: note.name,
          types: note.changeTypes,
          content: (
            <article
              id={`character-${note.characterCode}`}
              key={note.characterCode}
              className="min-w-0 scroll-mt-24 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5"
            >
              <header className="flex min-w-0 items-center gap-3 border-b border-[var(--color-border)] pb-4">
                <Link
                  locale={isRouteLocale(locale) ? undefined : "en"}
                  href={`/character/${note.characterCode}`}
                  className="relative block h-10 w-10 shrink-0 overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus)] lg:h-14 lg:w-14"
                >
                  <Image
                    src={note.portrait}
                    alt={note.name}
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                </Link>
                <div className="min-w-0">
                  <Link
                    locale={isRouteLocale(locale) ? undefined : "en"}
                    href={`/character/${note.characterCode}`}
                    className="block truncate text-base font-bold text-[var(--color-foreground)] outline-none hover:text-[var(--color-accent-foreground)] focus-visible:ring-2 focus-visible:ring-[var(--color-focus)] lg:text-lg"
                  >
                    {note.name}
                  </Link>
                  <div className="mt-1.5 flex flex-wrap gap-1 lg:mt-2">
                    {note.changeTypes.map((type) => (
                      <ChangeTypeBadgeStatic
                        key={type}
                        type={type}
                        count={note.changes.filter((change) => change.changeType === type).length}
                        label={tPatch(`types.${type}`)}
                      />
                    ))}
                  </div>
                </div>
              </header>

              {forecastCopy && (
                <blockquote className="my-3 border-s-2 border-[var(--color-accent)] ps-3 text-sm leading-6">
                  <span className="block font-semibold">{forecastCopy.original}</span>
                  <span lang="ko">{PATCH_13_3_INTENT[note.characterCode]}</span>
                </blockquote>
              )}
              {showDetailedPatchNotes ? (
                <ul className="min-w-0 divide-y divide-[var(--color-border)]">
                  {note.changes.map((change, changeIndex) => {
                    const detailText = change.description.join(" ");
                    return (
                      <li
                        key={`${note.characterCode}-${changeIndex}`}
                        className="grid min-w-0 gap-2 py-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-3"
                      >
                        <div className="pt-0.5">
                          <ChangeTypeBadgeStatic
                            type={change.changeType}
                            label={tPatch(`types.${change.changeType}`)}
                          />
                        </div>
                        <div className="min-w-0">
                          <h3 className="min-w-0 [overflow-wrap:anywhere] text-sm font-semibold leading-6 text-[var(--color-foreground)] sm:text-[0.95rem]">
                            {change.target}
                          </h3>
                          {change.valueSummary ? (
                            <p className="mt-1 min-w-0 [overflow-wrap:anywhere] font-mono text-xs leading-5 text-[var(--color-foreground)] sm:text-[13px]">
                              <PatchValueSummary
                                value={change.valueSummary}
                                changeType={change.changeType}
                              />
                            </p>
                          ) : null}
                          {detailText ? (
                            <p className="mt-1 text-xs leading-5 text-[var(--color-muted-foreground)] sm:text-sm">
                              {detailText}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mt-4 min-w-0 border-y border-[var(--color-border)] py-3 lg:mt-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {note.changeTypes.map((type) => (
                      <ChangeTypeBadgeStatic
                        key={type}
                        type={type}
                        label={tPatch(`types.${type}`)}
                      />
                    ))}
                    <span className="text-sm font-medium text-[var(--color-foreground)]">
                      {t("totalChanges", { count: note.changes.length })}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-[var(--color-muted-foreground)] sm:text-sm">
                    {t("detailSourceNotice")}
                  </p>
                </div>
              )}
            </article>
          ),
        }))}
      />
      {version === "12.6" && locale === "ko" ? <Patch126Extras /> : null}
      {version === "12.7" && locale === "ko" ? <Patch127Extras /> : null}
      {version === "13.3" && locale === "ko" ? <Patch133Extras /> : null}
      {version === "12.5" && locale === "ko" ? (
        <section
          className="dashboard-panel flex items-center gap-4 p-4 sm:p-6"
          aria-labelledby="patch-new-character"
        >
          <Image
            src="/characters/91.png"
            alt="세레스"
            width={122}
            height={160}
            className="h-24 w-auto shrink-0 object-contain sm:h-32"
          />
          <div>
            <p className="dashboard-kicker">신규 실험체 · 양손검</p>
            <h2
              id="patch-new-character"
              className="mt-1 text-lg font-bold text-[var(--color-foreground)]"
            >
              세레스
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--color-muted-foreground)]">
              경호(E)는 지정 아군이 받는 피해 일부를 대신 받고, 그 아군이 입힌 피해에 비례해
              회복합니다. 루치아를 경호할 때 사거리·피해 분담·회복 효과가 강화됩니다.
            </p>
            <p className="mt-2 text-sm font-semibold text-[var(--color-foreground)]">
              10월 6일까지 랭크 대전에서 선택할 수 없습니다.
            </p>
          </div>
        </section>
      ) : null}
      {(version === "12.5" || version === "12.4") && locale === "ko" ? (
        <section className="dashboard-panel p-4 sm:p-6" aria-labelledby="patch-balance-context">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="dashboard-kicker">공식 변경점 · 루미아 섬</p>
              <h2
                id="patch-balance-context"
                className="mt-2 text-lg font-bold text-[var(--color-foreground)]"
              >
                장비·특성·시스템 변경
              </h2>
              <p className="mt-2 text-sm leading-6 text-[var(--color-muted-foreground)]">
                실험체별 직접 조정과 별도로 적용되는 변경입니다. 코발트 프로토콜 전용 보정은
                포함하지 않았습니다.
              </p>
            </div>
            <a
              href={version === "12.5" ? PATCH_12_5_SOURCE : PATCH_12_4_SOURCE}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-semibold text-[var(--color-accent-foreground)] underline underline-offset-4"
            >
              {version} 공식 원문
            </a>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {(version === "12.5" ? PATCH_12_5_BALANCE_CONTEXT : PATCH_12_4_BALANCE_CONTEXT).map(
              (section) => (
                <details
                  key={section.title}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
                >
                  <summary className="cursor-pointer text-sm font-bold text-[var(--color-foreground)]">
                    {section.title}{" "}
                    <span className="font-normal text-[var(--color-muted-foreground)]">
                      · {section.entries.length}건
                    </span>
                  </summary>
                  <ul className="mt-3 divide-y divide-[var(--color-border)]">
                    {section.entries.map((entry) => (
                      <li key={entry.target} className="py-2 text-sm leading-6">
                        <span className="font-semibold text-[var(--color-foreground)]">
                          {entry.target}
                        </span>
                        <span className="ml-2 font-mono text-[var(--color-muted-foreground)]">
                          {entry.value}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              )
            )}
          </div>
        </section>
      ) : null}
      <nav
        aria-label={t("breadcrumb")}
        className="flex justify-between gap-4 border-t border-[var(--color-border)] pt-3 text-sm text-[var(--color-muted-foreground)]"
      >
        <Link
          locale={isRouteLocale(locale) ? undefined : "en"}
          className="inline-flex min-h-11 items-center gap-2"
          href={newerVersion ? `/patches/${newerVersion}` : "/patches"}
        >
          <ArrowLeft size={16} />
          {newerVersion ?? t("breadcrumb")}
        </Link>
        <Link
          locale={isRouteLocale(locale) ? undefined : "en"}
          className="inline-flex min-h-11 items-center gap-2"
          href={olderVersion ? `/patches/${olderVersion}` : "/patches"}
        >
          {olderVersion ?? t("breadcrumb")}
          <ArrowRight size={16} />
        </Link>
      </nav>
    </div>
  );
}
