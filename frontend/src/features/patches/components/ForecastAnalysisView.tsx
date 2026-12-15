import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { encodePublicAssetPath } from "@/features/character/components/shared/item-utils";
import { getTacticalSkillSetImagePath } from "@/features/character/lib/characterBuildChoices";
import { getItemImagePath } from "@/features/character/lib/itemImage";
import { getCharacterMiniWebpUrl } from "@/features/character/lib/characterMap";
import { hasTraitIcon } from "@/features/character/lib/traitCodes";
import { getWeaponGroupImageUrl } from "@/features/character/lib/weaponMap";
import { TONE_MARK } from "@/features/patches/components/PatchNoteParts";
import {
  getForecastAnalysis,
  getForecastCopy,
  type ForecastCopy,
  type ForecastRow,
} from "@/features/patches/lib/forecastAnalysis";
import { getPatchAnalysisVersions } from "@/features/patches/lib/patchAnalysis";
import { FORECAST_PATCH_VERSION } from "@/features/patches/lib/publicPatchVersion";
import {
  getObservedForecastTiers,
  type ObservedTier,
} from "@/features/patches/lib/server/observedForecastTiers";
import { TIER_DISPLAY_NAMES, TierBadge } from "@/features/rankings/components/TierBadge";
import { isPatchPageLocale, type RouteLocale } from "@/i18n/routing";
import { localizeRoutePath } from "@/shared/lib/seoLocales";
import fa from "./ForecastAnalysis.module.css";
import { ForecastBrowser } from "./ForecastBrowser";
import pn from "./PatchNotes.module.css";

const TIERS = ["S", "A", "B", "C", "D"] as const;
const TOP_LIMIT = 5;

const INDIRECT_ICON: Record<string, (code: number) => string | null | undefined> = {
  equipment: getItemImagePath,
  traits: (code) => (hasTraitIcon(code) ? `/TraitSkill/TraitSkillIcon_${code}.png` : null),
  skills: getTacticalSkillSetImagePath,
  weaponSkills: getWeaponGroupImageUrl,
};

function IndirectIcon({ category, code }: { category: string; code: number }) {
  const path = INDIRECT_ICON[category]?.(code);
  if (!path) return null;
  return (
    <span className={fa.indirectIcon} aria-hidden="true">
      <Image
        src={encodePublicAssetPath(path)}
        alt=""
        width={22}
        height={22}
        className="game-icon-art h-full w-full object-contain"
        unoptimized
      />
    </span>
  );
}

type IndirectGroups = ReturnType<typeof getForecastAnalysis>["indirectGroups"];

function moveKey(movement: number) {
  return movement > 0 ? "up" : movement < 0 ? "down" : undefined;
}

const TIER_ORDER = "DCBAS";
type Verdict = "hit" | "range" | "miss";

/** 실측 티어가 예측 중앙값과 같으면 적중, 예측 범위 안이면 범위 안, 아니면 빗나감 */
function forecastVerdict(row: ForecastRow, actual: ObservedTier): Verdict {
  if (actual.tier === row.tierMid) return "hit";
  const value = TIER_ORDER.indexOf(actual.tier);
  const low = TIER_ORDER.indexOf(row.tierLow);
  const high = TIER_ORDER.indexOf(row.tierHigh);
  return value >= Math.min(low, high) && value <= Math.max(low, high) ? "range" : "miss";
}

function tierLabel(tier: string) {
  return TIER_DISPLAY_NAMES[tier] ?? tier;
}

function Portrait({ code, size }: { code: number; size: number }) {
  return (
    <span className={pn.portrait} style={{ width: size, height: size, borderRadius: size / 4 }}>
      <Image
        src={getCharacterMiniWebpUrl(code)}
        alt=""
        fill
        sizes={`${size}px`}
        className="object-cover"
      />
    </span>
  );
}

function TierBoard({
  rows,
  copy,
  actuals,
}: {
  rows: ForecastRow[];
  copy: ForecastCopy;
  actuals: Record<string, ObservedTier> | null;
}) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="forecast-board-title">
      <div className={pn.sectionHead}>
        <h2 id="forecast-board-title">{copy.boardTitle}</h2>
        <span className="text-sm text-[var(--color-muted-foreground)]">{copy.boardHint}</span>
      </div>
      <div className={`${pn.card} ${fa.board}`}>
        {TIERS.map((tier) => {
          const members = rows
            .filter((row) => row.tierMid === tier)
            .sort((a, b) => b.movement - a.movement || b.delta.deltaWinRate - a.delta.deltaWinRate);
          return (
            <div key={tier} className={fa.boardRow}>
              <span className={fa.boardTier}>
                <TierBadge tier={tier} format="full" />
                <span className={pn.num}>{members.length}</span>
              </span>
              <div className="flex flex-wrap gap-1">
                {members.length === 0 ? (
                  <span className="text-sm text-[var(--color-muted-foreground)]">—</span>
                ) : (
                  members.map((row) => {
                    const move = moveKey(row.movement);
                    return (
                      <a
                        key={row.key}
                        href={`#forecast-${row.key}`}
                        className={fa.boardChip}
                        data-move={move}
                      >
                        <Portrait code={row.characterNum} size={26} />
                        {move ? (
                          <span
                            className={`${fa.boardMove} ${pn.toneText}`}
                            data-tone={move === "up" ? "buff" : "nerf"}
                          >
                            {move === "up" ? "▲" : "▼"}
                            {copy.fromTier.replace("{tier}", tierLabel(row.prev.tier))}
                          </span>
                        ) : null}
                        <span>{row.name}</span>
                        <span className={fa.weaponText}>{row.weapon}</span>
                        {actuals?.[`${row.characterNum}:${row.bestWeapon}`] ? (
                          <ActualMark
                            row={row}
                            actual={actuals[`${row.characterNum}:${row.bestWeapon}`]}
                            copy={copy}
                          />
                        ) : null}
                      </a>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ActualMark({
  row,
  actual,
  copy,
}: {
  row: ForecastRow;
  actual: ObservedTier;
  copy: ForecastCopy;
}) {
  const verdict = forecastVerdict(row, actual);
  return (
    <span
      className={fa.actualMark}
      data-verdict={verdict}
      title={`${copy.actualTier} ${tierLabel(actual.tier)} · ${copy.verdict[verdict]}`}
    >
      {verdict === "hit" ? "✓" : `${copy.actualShort} ${tierLabel(actual.tier)}`}
    </span>
  );
}

function ForecastCheck({
  rows,
  actuals,
  copy,
  collectedGames,
  ready,
  updatedAt,
  locale,
}: {
  rows: ForecastRow[];
  actuals: Record<string, ObservedTier>;
  copy: ForecastCopy;
  collectedGames: number;
  ready: boolean;
  updatedAt: string | null;
  locale: RouteLocale;
}) {
  const counts = { hit: 0, range: 0, miss: 0 };
  let measured = 0;
  for (const row of rows) {
    const actual = actuals[`${row.characterNum}:${row.bestWeapon}`];
    if (!actual) continue;
    measured += 1;
    counts[forecastVerdict(row, actual)] += 1;
  }
  if (measured === 0) return null;
  const date = updatedAt
    ? new Intl.DateTimeFormat(locale, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(updatedAt))
    : null;
  return (
    <section className={`${pn.card} ${fa.check}`} aria-labelledby="forecast-check-title">
      <div className={pn.sectionHead}>
        <h2 id="forecast-check-title" className="!text-lg">
          {copy.verifyTitle}
        </h2>
        <span className="text-sm text-[var(--color-muted-foreground)]">
          {copy.verifyBasis.replace("{games}", collectedGames.toLocaleString(locale))}
          {date ? ` · ${date}` : ""}
        </span>
      </div>
      <div className={fa.checkStats}>
        {(["hit", "range", "miss"] as const).map((verdict) => (
          <div key={verdict} className={fa.checkStat} data-verdict={verdict}>
            <span className={fa.checkLabel}>{copy.verdict[verdict]}</span>
            <span className={`${fa.checkValue} ${pn.num}`}>
              {counts[verdict]}
              <span className={fa.checkTotal}>/{measured}</span>
            </span>
          </div>
        ))}
      </div>
      <span className={fa.checkBar} aria-hidden="true">
        {(["hit", "range", "miss"] as const).map((verdict) =>
          counts[verdict] > 0 ? (
            <span key={verdict} data-verdict={verdict} style={{ flexGrow: counts[verdict] }} />
          ) : null
        )}
      </span>
      <p className={fa.checkNote}>
        {copy.verifyNote}
        {ready ? "" : ` ${copy.verifyEarly}`}
        {measured < rows.length
          ? ` ${copy.verifyMissing.replace("{count}", String(rows.length - measured))}`
          : ""}
      </p>
    </section>
  );
}

function MoverList({
  title,
  tone,
  rows,
  copy,
  locale,
}: {
  title: string;
  tone: "buff" | "nerf";
  rows: ForecastRow[];
  copy: ForecastCopy;
  locale: RouteLocale;
}) {
  const signed = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
    signDisplay: "exceptZero",
  });
  return (
    <div className={`${pn.card} ${fa.moverCard}`}>
      <h3 className={pn.toneText} data-tone={tone}>
        {TONE_MARK[tone]} {title}
      </h3>
      <ul className={fa.moverList}>
        {rows.map((row) => (
          <li key={row.key} className={fa.moverItem}>
            <Portrait code={row.characterNum} size={28} />
            <a href={`#forecast-${row.key}`} className="min-w-0 truncate font-semibold">
              {row.name} <span className={fa.weaponText}>{row.weapon}</span>
            </a>
            <span className={fa.moverTiers}>
              <TierBadge tier={row.prev.tier} format="full" />
              <span className={fa.arrowSoft} aria-hidden="true">
                →
              </span>
              <TierBadge tier={row.tierMid} format="full" />
            </span>
            <span className={fa.moverDelta}>
              {copy.win}{" "}
              <span
                className={`${pn.num} ${row.delta.deltaWinRate >= 0 ? fa.deltaUp : fa.deltaDown}`}
              >
                {signed.format(row.delta.deltaWinRate)}%p
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function IndirectChips({
  groups,
  copy,
  total,
}: {
  groups: IndirectGroups;
  copy: ForecastCopy;
  total: number;
}) {
  return (
    <section className={`${pn.card} ${fa.indirect}`} aria-labelledby="forecast-indirect-title">
      <div className={pn.sectionHead}>
        <h2 id="forecast-indirect-title" className="!text-lg">
          {copy.indirect} <span className={`${pn.num} ${pn.muted} font-medium`}>{total}</span>
        </h2>
        <span className="text-sm text-[var(--color-muted-foreground)]">{copy.indirectHint}</span>
      </div>
      {groups
        .filter((group) => group.items.length > 0)
        .map((group) => (
          <div key={group.category} className={fa.indirectRow}>
            <span className={fa.indirectLabel}>
              {copy[group.category]} <span className={pn.num}>{group.items.length}</span>
            </span>
            <div className={fa.indirectChips}>
              {group.items.map((item) => {
                const types = new Set(item.diffs.map((diff) => diff.changeType));
                const tone =
                  types.has("rework") || (types.has("buff") && types.has("nerf"))
                    ? "rework"
                    : types.has("buff")
                      ? "buff"
                      : "nerf";
                return (
                  <details key={`${group.category}-${item.code}`} className={fa.indirectChip}>
                    <summary>
                      <span className={`${pn.toneText} text-[10px]`} data-tone={tone}>
                        {TONE_MARK[tone]}
                      </span>
                      <IndirectIcon category={group.category} code={item.code} />
                      {item.name}
                    </summary>
                    <ul className={fa.indirectDiffs}>
                      {item.diffs.map((diff, idx) => (
                        <li key={`${diff.stat}-${idx}`}>
                          <span className={pn.toneText} data-tone={diff.changeType}>
                            {TONE_MARK[diff.changeType]}
                          </span>{" "}
                          <span lang="ko" className={pn.muted}>
                            {diff.stat}
                          </span>{" "}
                          <span className={pn.num}>{diff.valueSummary}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              })}
            </div>
          </div>
        ))}
    </section>
  );
}

export async function ForecastAnalysisView({ locale }: { locale: RouteLocale }) {
  const [copy, observed] = await Promise.all([
    getForecastCopy(locale),
    getObservedForecastTiers(FORECAST_PATCH_VERSION),
  ]);
  const data = getForecastAnalysis(locale, copy);
  const actuals = observed?.tiers ?? null;
  const keep = data.rows.filter((row) => row.movement === 0).length;
  const topUp = data.rows
    .filter((row) => row.movement > 0)
    .sort((a, b) => b.delta.deltaWinRate - a.delta.deltaWinRate)
    .slice(0, TOP_LIMIT);
  const topDown = data.rows
    .filter((row) => row.movement < 0)
    .sort((a, b) => a.delta.deltaWinRate - b.delta.deltaWinRate)
    .slice(0, TOP_LIMIT);
  const number = (value: number) => value.toLocaleString(locale);

  return (
    <div className={`page-shell grid min-w-0 gap-6 ${pn.page}`}>
      <header className="flex flex-col gap-4">
        <div className={fa.topBar}>
          <nav className={fa.versionTabs} aria-label={copy.forecast}>
            {getPatchAnalysisVersions().map((version) => (
              <Link
                key={version}
                aria-current={version === "13.3" ? "page" : undefined}
                href={localizeRoutePath(
                  `/patch-analysis/${version}`,
                  isPatchPageLocale(locale, version) ? locale : "en"
                )}
              >
                {version}
              </Link>
            ))}
          </nav>
          <Link className={fa.notesLink} href={localizeRoutePath("/patches/13.3", locale)}>
            {copy.notes} <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
        <div className="flex flex-col gap-2">
          <div className={pn.metaRow}>
            <span className={fa.forecastTag}>{copy.forecastBadge}</span>
            <span>{copy.basis}</span>
            <span aria-hidden="true">·</span>
            <span>
              {copy.training} <span className={pn.num}>{number(data.training)}</span>
            </span>
          </div>
          <h1 className={fa.title}>{copy.headline}</h1>
          <p className={fa.lead}>{copy.lead.replace("{count}", number(data.direct))}</p>
        </div>
      </header>

      <section className={pn.summary} aria-label={copy.forecast}>
        <div>
          <span className={pn.summaryLabel}>{copy.direct}</span>
          <span className={`${pn.summaryValue} ${pn.num}`}>{number(data.direct)}</span>
          <span className={pn.summarySub}>{copy.results}</span>
        </div>
        <div>
          <span className={pn.summaryLabel}>▲ {copy.up}</span>
          <span className={`${pn.summaryValue} ${pn.num} ${pn.toneText}`} data-tone="buff">
            {number(data.up)}
          </span>
        </div>
        <div>
          <span className={pn.summaryLabel}>{copy.keep}</span>
          <span className={`${pn.summaryValue} ${pn.num}`}>{number(keep)}</span>
        </div>
        <div>
          <span className={pn.summaryLabel}>▼ {copy.down}</span>
          <span className={`${pn.summaryValue} ${pn.num} ${pn.toneText}`} data-tone="nerf">
            {number(data.down)}
          </span>
        </div>
      </section>

      {observed && actuals ? (
        <ForecastCheck
          rows={data.rows}
          actuals={actuals}
          copy={copy}
          collectedGames={observed.collectedGames}
          ready={observed.ready}
          updatedAt={observed.updatedAt}
          locale={locale}
        />
      ) : null}

      <TierBoard rows={data.rows} copy={copy} actuals={actuals} />

      {topUp.length > 0 || topDown.length > 0 ? (
        <section className={fa.movers}>
          {topUp.length > 0 ? (
            <MoverList title={copy.topUp} tone="buff" rows={topUp} copy={copy} locale={locale} />
          ) : null}
          {topDown.length > 0 ? (
            <MoverList
              title={copy.topDown}
              tone="nerf"
              rows={topDown}
              copy={copy}
              locale={locale}
            />
          ) : null}
        </section>
      ) : null}

      <IndirectChips groups={data.indirectGroups} copy={copy} total={data.indirectNames.length} />

      <section className="flex flex-col gap-3" aria-labelledby="forecast-list-title">
        <div className={pn.sectionHead}>
          <h2 id="forecast-list-title">{copy.listTitle}</h2>
        </div>
        <ForecastBrowser copy={copy} rows={data.rows} locale={locale} actuals={actuals} />
      </section>
    </div>
  );
}
