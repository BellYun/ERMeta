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
import {
  groupChangeType,
  SplitBar,
  splitPatchTarget,
  TONE_MARK,
  TonePill,
} from "@/features/patches/components/PatchNoteParts";
import { Patch126Intro, Patch126Extras } from "@/features/patches/components/Patch126Overview";
import { Patch127Intro, Patch127Extras } from "@/features/patches/components/Patch127Overview";
import { Patch133Overview, Patch133Extras } from "@/features/patches/components/Patch133Overview";
import {
  PatchNotesBrowser,
  PatchVersionSelect,
} from "@/features/patches/components/PatchNotesBrowser";
import { getForecastCopy } from "@/features/patches/lib/forecastAnalysis";
import { getPatchReleaseDate } from "@/features/patches/lib/patchReleaseDates";
import { FORECAST_PATCH_VERSION } from "@/features/patches/lib/publicPatchVersion";
import { Link } from "@/i18n/navigation";
import { patchDataLanguage, isRouteLocale, type RouteLocale } from "@/i18n/routing";
import { loadL10nMap } from "@/shared/lib/serverL10n";
import { getStaticTranslator } from "@/shared/lib/staticIntl";
import styles from "./PatchNotes.module.css";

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

  return (
    <>
      <span className={styles.valueBefore}>{before}</span>
      <span className={styles.valueArrow} aria-hidden="true">
        →
      </span>
      {changedParts.map((part, index) =>
        part.changed ? (
          <span
            key={`${part.text}-${index}`}
            data-patch-value-change
            data-tone={changeType}
            className={styles.valueChanged}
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
  const [t, forecastCopy] = await Promise.all([
    getStaticTranslator("patches", language),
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
      const groupType = groupChangeType(note.changes);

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
        index: t("indexLabel"),
      }
    : locale === "ko"
      ? {
          all: "전체",
          buff: "상향",
          nerf: "하향",
          rework: "조정",
          search: "실험체 검색 · 초성 가능",
          empty: "해당하는 변경 내역이 없습니다.",
          reset: "검색 초기화",
          index: t("indexLabel"),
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
            index: t("indexLabel"),
          }
        : {
            all: "All",
            buff: "Buffs",
            nerf: "Nerfs",
            rework: "Adjustments",
            search: "Search characters",
            empty: "No matching changes.",
            reset: "Clear search",
            index: t("indexLabel"),
          };
  const linkLocale = isRouteLocale(locale) ? undefined : "en";
  const releaseDate = getPatchReleaseDate(version);
  const groupCounts = displayNotes.reduce(
    (acc, note) => ({ ...acc, [note.groupType]: acc[note.groupType] + 1 }),
    { buff: 0, nerf: 0, rework: 0 } as Record<"buff" | "nerf" | "rework", number>
  );

  return (
    <div className={`page-shell flex min-w-0 flex-col gap-6 ${styles.page}`}>
      <SiteContentAd />
      <header className="flex min-w-0 flex-col gap-3">
        <Link locale={linkLocale} href="/patches" className={styles.breadcrumb}>
          <ArrowLeft size={14} aria-hidden="true" />
          {t("breadcrumb")}
        </Link>
        <div className={styles.detailHead}>
          <div className="flex min-w-0 flex-col gap-2">
            <div className={styles.metaRow}>
              {currentVersionIndex === 0 ? (
                <span className={styles.latestTag}>{t("latestBadge")}</span>
              ) : null}
              {releaseDate ? <span className={styles.num}>{releaseDate}</span> : null}
            </div>
            <h1 className={styles.detailTitle}>{t("detailHeading", { patch: version })}</h1>
          </div>
          <div className={styles.headActions}>
            {olderVersion ? (
              <Link
                locale={linkLocale}
                href={`/patches/${olderVersion}`}
                className={styles.ghostButton}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span className={styles.num}>{olderVersion}</span>
              </Link>
            ) : null}
            <PatchVersionSelect
              versions={versions}
              current={version}
              label={locale === "ko" ? "패치 선택" : t("breadcrumb")}
            />
            {newerVersion ? (
              <Link
                locale={linkLocale}
                href={`/patches/${newerVersion}`}
                className={styles.ghostButton}
              >
                <span className={styles.num}>{newerVersion}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      <section className={styles.summary} aria-label={t("summaryLabel")}>
        <div>
          <span className={styles.summaryLabel}>{t("summaryCharacters")}</span>
          <span className={`${styles.summaryValue} ${styles.num}`}>
            {summary.characterCount}
            <span className={styles.summaryUnit}>
              {t("totalChanges", { count: summary.totalChanges })}
            </span>
          </span>
          <SplitBar buffs={summary.buffs} nerfs={summary.nerfs} reworks={summary.reworks} />
        </div>
        {(["buff", "nerf", "rework"] as const).map((type) => (
          <div key={type}>
            <span className={styles.summaryLabel}>{labels[type]}</span>
            <span
              className={`${styles.summaryValue} ${styles.num} ${styles.toneText}`}
              data-tone={type}
            >
              {groupCounts[type]}
            </span>
            <span className={styles.summarySub}>
              {type === "rework"
                ? t("summaryReworkHint")
                : t("summaryChangeCount", {
                    count: type === "buff" ? summary.buffs : summary.nerfs,
                  })}
            </span>
          </div>
        ))}
      </section>

      {forecastCopy && <Patch133Overview copy={forecastCopy} locale={locale} />}
      {version === "12.6" && locale === "ko" ? <Patch126Intro /> : null}
      {version === "12.7" && locale === "ko" ? <Patch127Intro /> : null}
      <PatchNotesBrowser
        key={version}
        labels={labels}
        entries={displayNotes.map((note) => ({
          code: note.characterCode,
          name: note.name,
          portrait: note.portrait,
          types: note.changeTypes,
          groupType: note.groupType,
          changeCount: note.changes.length,
          content: (
            <article
              id={`character-${note.characterCode}`}
              key={note.characterCode}
              className={`${styles.card} ${styles.noteCard}`}
            >
              <header className={styles.noteHead}>
                <Link
                  locale={linkLocale}
                  href={`/character/${note.characterCode}`}
                  className={styles.portrait}
                  style={{ width: 44, height: 44, borderRadius: 11 }}
                  tabIndex={-1}
                  aria-hidden="true"
                >
                  <Image src={note.portrait} alt="" fill sizes="44px" className="object-cover" />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    locale={linkLocale}
                    href={`/character/${note.characterCode}`}
                    className={`block truncate ${styles.noteName}`}
                  >
                    {note.name}
                  </Link>
                  <div className={styles.noteSub}>
                    <TonePill type={note.groupType} label={labels[note.groupType]} />
                    <span>{t("totalChanges", { count: note.changes.length })}</span>
                  </div>
                </div>
                <Link
                  locale={linkLocale}
                  href={`/character/${note.characterCode}`}
                  className={styles.statsLink}
                >
                  {t("statsLink")} →
                </Link>
              </header>

              {forecastCopy && PATCH_13_3_INTENT[note.characterCode] ? (
                <p className={styles.intent}>
                  <strong>{forecastCopy.original}</strong>
                  <span lang="ko">{PATCH_13_3_INTENT[note.characterCode]}</span>
                </p>
              ) : null}
              {showDetailedPatchNotes ? (
                <ul className={styles.changes}>
                  {note.changes.map((change, changeIndex) => {
                    const detailText = change.description.join(" ");
                    const target = splitPatchTarget(change.target);
                    return (
                      <li key={`${note.characterCode}-${changeIndex}`} className={styles.change}>
                        <span className={styles.keyBadge} data-plain={target.key ? undefined : ""}>
                          {target.key ?? "·"}
                        </span>
                        <h3 className={styles.changeTarget}>
                          {target.skill ? (
                            <>
                              <b>{target.skill}</b>
                              <span className={styles.changeSep} aria-hidden="true">
                                ·
                              </span>
                              <span className={styles.changeStat}>{target.stat}</span>
                            </>
                          ) : (
                            <b>{target.stat}</b>
                          )}
                        </h3>
                        {change.valueSummary ? (
                          <p className={`m-0 ${styles.changeValue}`}>
                            <PatchValueSummary
                              value={change.valueSummary}
                              changeType={change.changeType}
                            />
                          </p>
                        ) : null}
                        <span
                          className={`${styles.changeMark} ${styles.toneText}`}
                          data-tone={change.changeType}
                          aria-label={labels[change.changeType]}
                          title={labels[change.changeType]}
                        >
                          {TONE_MARK[change.changeType]}
                        </span>
                        {detailText ? <p className={styles.changeDetail}>{detailText}</p> : null}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className={styles.intent}>
                  <div className="flex flex-wrap items-center gap-2">
                    {note.changeTypes.map((type) => (
                      <TonePill key={type} type={type} label={labels[type]} />
                    ))}
                    <span>{t("totalChanges", { count: note.changes.length })}</span>
                  </div>
                  <p className="mt-2">{t("detailSourceNotice")}</p>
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
          <div className="mt-6 grid gap-3 md:grid-cols-2">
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
      <nav aria-label={t("breadcrumb")} className={styles.pager}>
        <Link locale={linkLocale} href={olderVersion ? `/patches/${olderVersion}` : "/patches"}>
          <ArrowLeft size={16} aria-hidden="true" />
          {olderVersion ? t("detailHeading", { patch: olderVersion }) : t("breadcrumb")}
        </Link>
        <Link locale={linkLocale} href={newerVersion ? `/patches/${newerVersion}` : "/patches"}>
          {newerVersion ? t("detailHeading", { patch: newerVersion }) : t("breadcrumb")}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </nav>
    </div>
  );
}
