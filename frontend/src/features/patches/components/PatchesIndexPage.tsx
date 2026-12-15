/* Hallmark · genre: modern-minimal · macrostructure: Index-First ledger · design-system: design.md · designed-as-app
 * pre-emit critique: P5 H5 E5 S5 R5 V5
 */
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { getAllPatchVersions, getNotesByPatch, getPatchSummary } from "@/data/patch-notes";
import { SiteContentAd } from "@/features/ads/components/SiteContentAd";
import {
  buildFallbackMap,
  getCharacterMiniWebpUrl,
  resolveCharacterName,
} from "@/features/character/lib/characterMap";
import { groupChangeType, SplitBar, TONE_MARK } from "@/features/patches/components/PatchNoteParts";
import { getPatchReleaseDate } from "@/features/patches/lib/patchReleaseDates";
import { Link } from "@/i18n/navigation";
import { LANGUAGE_BY_ROUTE_LOCALE, patchDataLanguage, type RouteLocale } from "@/i18n/routing";
import { loadL10nMap } from "@/shared/lib/serverL10n";
import { getStaticTranslator } from "@/shared/lib/staticIntl";
import styles from "./PatchNotes.module.css";

export const dynamic = "force-static";

export async function generateMetadata(locale: RouteLocale = "ko"): Promise<Metadata> {
  const t = await getStaticTranslator("patches", LANGUAGE_BY_ROUTE_LOCALE[locale]);
  const title = t("indexTitle");
  return {
    title,
    description: t("indexDescription"),
    alternates: { canonical: "/patches" },
    openGraph: {
      title,
      description: t("indexDescription"),
      type: "website",
    },
    robots: { index: true, follow: true },
  };
}

const ROSTER_LIMIT = 6;
const AVATAR_LIMIT = 5;

type ChangeKind = "buff" | "nerf" | "rework";

export default async function PatchesIndexPage({ locale = "ko" }: { locale?: RouteLocale }) {
  const t = await getStaticTranslator("patches", LANGUAGE_BY_ROUTE_LOCALE[locale]);
  const l10n = loadL10nMap(patchDataLanguage(locale));
  const fallbackMap = buildFallbackMap();
  const nameCollator = new Intl.Collator(locale, { usage: "sort" });
  const versions = getAllPatchVersions();
  const patches = versions.map((version) => {
    const roster = getNotesByPatch(version)
      .map((note) => ({
        code: note.characterCode,
        name: resolveCharacterName(note.characterCode, l10n, fallbackMap),
        groupType: groupChangeType(note.changes) as ChangeKind,
        changeCount: note.changes.length,
      }))
      .sort((a, b) => b.changeCount - a.changeCount || nameCollator.compare(a.name, b.name));
    return {
      summary: getPatchSummary(version),
      date: getPatchReleaseDate(version),
      roster,
    };
  });
  const [latest, ...archive] = patches;
  const seasonGroups = Array.from(
    archive.reduce((groups, patch) => {
      const season = patch.summary.patch.split(".")[0] ?? patch.summary.patch;
      groups.set(season, [...(groups.get(season) ?? []), patch]);
      return groups;
    }, new Map<string, typeof archive>())
  );
  const maxChanges = Math.max(1, ...archive.map((patch) => patch.summary.totalChanges));
  const kindLabel: Record<ChangeKind, string> = {
    buff: t("counts.buff"),
    nerf: t("counts.nerf"),
    rework: t("counts.rework"),
  };
  const rosterTitle: Record<ChangeKind, string> = {
    buff: t("rosterBuff"),
    nerf: t("rosterNerf"),
    rework: t("rosterRework"),
  };

  return (
    <div className={`page-shell flex min-w-0 flex-col gap-6 ${styles.page}`}>
      <SiteContentAd />
      <header className={styles.indexHeader}>
        <h1>{t("indexTitle")}</h1>
        <p>{t("indexSubtitle")}</p>
      </header>

      {latest && (
        <Link href={`/patches/${latest.summary.patch}`} className={styles.latest}>
          <div className={styles.latestSummary}>
            <div className={styles.metaRow}>
              <span className={styles.latestTag}>{t("latestBadge")}</span>
              {latest.date ? <span className={styles.num}>{latest.date}</span> : null}
            </div>
            <span className={`${styles.latestVersion} ${styles.num}`}>{latest.summary.patch}</span>
            <span className="text-sm">
              {t("characterCount", { count: latest.summary.characterCount })} ·{" "}
              {t("totalChanges", { count: latest.summary.totalChanges })}
            </span>
            <SplitBar
              buffs={latest.summary.buffs}
              nerfs={latest.summary.nerfs}
              reworks={latest.summary.reworks}
            />
            <div className={styles.countRow}>
              {(["buff", "nerf", "rework"] as const).map((kind) => {
                const count =
                  kind === "buff"
                    ? latest.summary.buffs
                    : kind === "nerf"
                      ? latest.summary.nerfs
                      : latest.summary.reworks;
                return count > 0 ? (
                  <span key={kind} className={styles.toneText} data-tone={kind}>
                    {TONE_MARK[kind]} {kindLabel[kind]} <span className={styles.num}>{count}</span>
                  </span>
                ) : null;
              })}
            </div>
            <span className={styles.primaryCta}>
              {t("viewPatch", { patch: latest.summary.patch })}
              <ArrowRight size={14} aria-hidden="true" />
            </span>
          </div>
          <div className={styles.latestRoster}>
            {(["buff", "nerf", "rework"] as const).map((kind) => {
              const members = latest.roster.filter((member) => member.groupType === kind);
              if (members.length === 0) return null;
              return (
                <div key={kind} className={styles.rosterGroup}>
                  <span className={`${styles.rosterTitle} ${styles.toneText}`} data-tone={kind}>
                    {TONE_MARK[kind]} {rosterTitle[kind]}{" "}
                    <span className={`${styles.num} ${styles.muted}`}>{members.length}</span>
                  </span>
                  <div className={styles.chips}>
                    {members.slice(0, ROSTER_LIMIT).map((member) => (
                      <span key={member.code} className={styles.chip}>
                        <span
                          className={styles.portrait}
                          style={{ width: 24, height: 24, borderRadius: 6 }}
                        >
                          <Image
                            src={getCharacterMiniWebpUrl(member.code)}
                            alt=""
                            fill
                            sizes="24px"
                            className="object-cover"
                          />
                        </span>
                        {member.name}
                      </span>
                    ))}
                    {members.length > ROSTER_LIMIT ? (
                      <span className={styles.chipMore}>+{members.length - ROSTER_LIMIT}</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </Link>
      )}

      {seasonGroups.length > 0 ? (
        <section className="flex flex-col gap-3">
          <div className={styles.sectionHead}>
            <h2>{locale === "ko" ? "지난 패치" : t("archiveTitle")}</h2>
            <span className="text-sm text-[var(--color-muted-foreground)]">
              {t("archiveCaption")}
            </span>
          </div>
          {seasonGroups.map(([season, seasonPatches]) => (
            <div key={season} className={`${styles.card} ${styles.season}`}>
              <div className={styles.seasonHead}>
                <span>{t("seasonLabel", { season })}</span>
                <span className={`${styles.num} ${styles.muted}`}>
                  {t("patchCount", { count: seasonPatches.length })}
                </span>
              </div>
              <ol className="m-0 list-none p-0">
                {seasonPatches.map(({ summary, date, roster }) => (
                  <li key={summary.patch}>
                    <Link href={`/patches/${summary.patch}`} className={styles.archiveRow}>
                      <span className={styles.archiveVersion}>
                        <span className={styles.num}>{summary.patch}</span>
                        {date ? <span className={styles.num}>{date}</span> : <span />}
                      </span>
                      <span className={styles.rowMiddle}>
                        <span className={styles.archiveCounts}>
                          {t("characterCount", { count: summary.characterCount })} ·{" "}
                          <span className={styles.num}>
                            {t("totalChanges", { count: summary.totalChanges })}
                          </span>
                        </span>
                        <span className={styles.archiveBar}>
                          <span style={{ width: `${(summary.totalChanges / maxChanges) * 100}%` }}>
                            <SplitBar
                              buffs={summary.buffs}
                              nerfs={summary.nerfs}
                              reworks={summary.reworks}
                              thin
                            />
                          </span>
                          <span className={`${styles.num} whitespace-nowrap`}>
                            <span className={styles.toneText} data-tone="buff">
                              ▲{summary.buffs}
                            </span>{" "}
                            <span className={styles.toneText} data-tone="nerf">
                              ▼{summary.nerfs}
                            </span>
                            {summary.reworks > 0 ? (
                              <>
                                {" "}
                                <span className={styles.toneText} data-tone="rework">
                                  ◆{summary.reworks}
                                </span>
                              </>
                            ) : null}
                          </span>
                        </span>
                        <span className={styles.avatars} aria-hidden="true">
                          {roster.slice(0, AVATAR_LIMIT).map((member) => (
                            <span
                              key={member.code}
                              className={styles.portrait}
                              title={member.name}
                              style={{ width: 26, height: 26, borderRadius: 8 }}
                            >
                              <Image
                                src={getCharacterMiniWebpUrl(member.code)}
                                alt=""
                                fill
                                sizes="26px"
                                className="object-cover"
                              />
                            </span>
                          ))}
                          {roster.length > AVATAR_LIMIT ? (
                            <span className="ml-2 text-xs text-[var(--color-muted-foreground)]">
                              +{roster.length - AVATAR_LIMIT}
                            </span>
                          ) : null}
                        </span>
                      </span>
                      <ArrowRight size={16} className={styles.arrow} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
