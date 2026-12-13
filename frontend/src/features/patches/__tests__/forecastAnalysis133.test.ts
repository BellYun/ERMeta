import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  generateMetadata,
  generateStaticParams as analysisParams,
} from "@/app/(site)/[locale]/patch-analysis/[version]/page";
import { generateStaticParams as notesParams } from "@/app/(site)/[locale]/patches/[version]/page";
import { PATCH_13_3_FORECAST_REASONS } from "@/data/13.3-forecast-reasons";
import { getNotesByPatch, getStatsPatchVersions } from "@/data/patch-notes";
import { getCharacterTierForecasts } from "@/data/patch-tier-forecasts";
import { getItemImagePath } from "@/features/character/lib/itemImage";
import { HomePatchAnalysisPreview } from "@/features/home/components/HomePatchAnalysisPreview";
import { ForecastAnalysisView } from "@/features/patches/components/ForecastAnalysisView";
import PatchAnalysisPage from "@/features/patches/components/PatchAnalysisPage";
import { getForecastAnalysis, getForecastCopy } from "@/features/patches/lib/forecastAnalysis";
import {
  getPatchAnalysisData,
  getPatchAnalysisVersions,
} from "@/features/patches/lib/patchAnalysis";
import {
  isPublicPatchVersion,
  isPublicStatsPatchVersion,
} from "@/features/patches/lib/publicPatchVersion";
import { fetchRankingData } from "@/features/rankings/lib/ranking";
import { PATCH_PAGE_LOCALES } from "@/i18n/routing";
import { createDataset } from "../../../../scripts/lib/patch-forecast-dataset.mjs";

vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/i18n/navigation", () => ({ Link: "a", useRouter: vi.fn() }));

vi.mock("@/features/season-recap/lib/server/seasonSnapshot", () =>
  import("@/features/season-recap/__tests__/fixtures/seasonStats")
);

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  const { forecastSnapshotFs } = await import("./fixtures/forecastSnapshot.mjs");
  return { ...fs, ...forecastSnapshotFs(fs) };
});

describe("13.3 정적 사전 분석", () => {
  it("패치노트와 분석을 다섯 언어로 공개하고 13.3을 최신 실측 패치로 제공한다", () => {
    expect(isPublicPatchVersion("13.3")).toBe(true);
    expect(getNotesByPatch("13.3")).toHaveLength(29);
    expect(isPublicStatsPatchVersion("13.3")).toBe(true);
    expect(getStatsPatchVersions()[0]).toBe("13.3");
    expect(getPatchAnalysisVersions().slice(0, 2)).toEqual(["13.3", "13.2"]);
    for (const params of [analysisParams(), notesParams()]) {
      expect(params.filter((p) => p.version === "13.3").map((p) => p.locale)).toEqual(
        PATCH_PAGE_LOCALES
      );
      expect(params).toContainEqual({ locale: "ko", version: "12.7" });
    }
  });

  it("간접 변경 장비 15종의 코드가 공개 이미지 파일과 연결된다", async () => {
    const { indirectGroups } = getForecastAnalysis("ko", await getForecastCopy("ko"));
    const equipment = indirectGroups.find((group) => group.category === "equipment")!.items;

    expect(equipment).toHaveLength(15);
    expect(equipment).toContainEqual(expect.objectContaining({ code: 114405, name: "트윈보우" }));
    expect(equipment).toContainEqual(expect.objectContaining({ code: 202510, name: "고스트" }));
    for (const { code, name } of equipment) {
      expect(code, name).toBeTypeOf("number");
      const path = getItemImagePath(code);
      expect(path, name).toMatch(/^\//);
      expect(existsSync(join(process.cwd(), "public", path!)), name).toBe(true);
    }
  });

  it("13.3 분석 페이지는 사전 예측을 표시하고 사후 실측 조회를 막는다", async () => {
    const page = await PatchAnalysisPage({ version: "13.3", locale: "ja" });
    expect(page.type).toBe(ForecastAnalysisView);
    expect(page.props.locale).toBe("ja");
    const copy = await getForecastCopy("ja");
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "ja", version: "13.3" }),
    });
    expect(metadata).toMatchObject({ title: copy.title, description: copy.intro });
    await expect(getPatchAnalysisData("13.3")).rejects.toThrow("No post-patch observations");
  });

  it("홈에 사전 분석 제목과 13.3 예측 상세 링크를 표시한다", async () => {
    const html = renderToStaticMarkup(await HomePatchAnalysisPreview({ locale: "ko" }));
    expect(html).toContain("13.3 패치 사전 분석");
    expect(html).toContain('href="/patch-analysis/13.3"');
  });

  it("13.3 다이아+ 순위에서 13.3과 13.2 실측 표본을 조회한다", async () => {
    const data = await fetchRankingData("13.3", "DIAMOND_PLUS", true);
    expect(data).toMatchObject({ patchVersion: "13.3", previousPatch: "13.2" });
    expect(data.rankings.reduce((sum, row) => sum + row.totalGames, 0)).toBe(251_795);
    expect(data.previousRankings.reduce((sum, row) => sum + row.totalGames, 0)).toBe(792_185);
  });

  it("13.2는 표본이 있는 직전 패치 12.7과 비교한다", async () => {
    await expect(getPatchAnalysisData("13.2")).resolves.toMatchObject({
      currentPatch: "13.2",
      previousPatch: "12.7",
      totalMatches: 792_185,
      previousTotalMatches: 1_600_921,
    });
  });

  it("다섯 언어의 원본 메시지에 모든 모델 피처의 레이블이 있다", () => {
    const [input] = createDataset("app").inputs("13.3", "13.2");
    for (const locale of PATCH_PAGE_LOCALES) {
      const file = new URL(`../../../../messages/${locale}.json`, import.meta.url);
      const labels = JSON.parse(readFileSync(file, "utf8")).forecastAnalysis.feature;
      for (const key of Object.keys(input.features)) {
        expect(labels[key], `${locale} / ${key}`).toMatch(/\S/);
      }
    }
  });

  it.each(PATCH_PAGE_LOCALES)("%s에서 직전 지표와 예측값·범위·사례를 연결한다", async (locale) => {
    const data = getForecastAnalysis(locale, await getForecastCopy(locale));
    expect(data).toMatchObject({ training: 1927, direct: 38 });
    expect(data.up).toBeGreaterThan(0);
    expect(data.down).toBeGreaterThan(0);
    expect(data.rows).toHaveLength(38);
    expect(new Set(data.rows.map((row) => row.key)).size).toBe(38);
    for (const row of data.rows) {
      expect(row.prev.totalGames).toBeGreaterThan(0);
      expect(row.expected.winRate - row.prev.winRate).toBeCloseTo(row.delta.deltaWinRate);
      expect(row.expected.averageRP - row.prev.averageRP).toBeCloseTo(row.delta.deltaAverageRP);
      expect(row.analogs).toHaveLength(3);
      for (const factors of Object.values(row.factorGroups)) {
        expect(factors.every((f) => f.label && Number.isFinite(f.contribution))).toBe(true);
      }
      expect(row.changes.length).toBeGreaterThan(0);
      expect(Boolean(row.intent)).toBe(true);
    }
    const crossbow = data.rows.find((row) => row.key === "6-8")!;
    expect(crossbow.intent).toContain("석궁 나딘");
    expect(crossbow.changes[0].valueSummary).toBe("75% → 85%");
    if (locale === "ko") {
      for (const row of data.rows) {
        const key = `${row.characterNum}:${row.bestWeapon}`;
        expect(PATCH_13_3_FORECAST_REASONS[key]?.length ?? 0).toBeGreaterThan(20);
        expect(row.summary).toBe(PATCH_13_3_FORECAST_REASONS[key]);
      }
    }
    expect(data.rows.find((row) => row.key === "6-7")).toBeUndefined();
    expect(getCharacterTierForecasts("13.3", 6)).toContainEqual(
      expect.objectContaining({
        weaponCode: 8,
        tierMid: crossbow.tierMid,
        reason: expect.stringContaining("13.2"),
      })
    );
  });
});
