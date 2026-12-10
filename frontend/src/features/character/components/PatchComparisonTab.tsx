"use client";

import { BarChart2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import type { CharacterStatsResponse } from "@/app/api/character/stats/[characterCode]/route";
import { usesEarnedRP } from "@/features/synergy/lib/rpMetric";
import { cn } from "@/shared/lib/utils";

// recharts 는 ~250KB. 두 LineChart 는 chartData.length>=2 분기에서만 렌더되므로 dynamic.
const PatchComparisonCharts = dynamic(() => import("./PatchComparisonCharts"), {
  ssr: false,
  loading: () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
      <div className="h-[160px] sm:h-[220px] rounded-md bg-[var(--color-surface-2)]" />
      <div className="h-[160px] sm:h-[220px] rounded-md bg-[var(--color-surface-2)]" />
    </div>
  ),
});

interface PatchComparisonTabProps {
  patchVersions: string[];
  chartData: { patch: string; winRate: number; averageRP: number }[];
  stats: CharacterStatsResponse | null;
  loading: boolean;
  selectedCode: number;
}

export function PatchComparisonTab({
  patchVersions,
  chartData,
  stats,
  loading,
  selectedCode,
}: PatchComparisonTabProps) {
  const t = useTranslations("characterPatch");
  const locale = useLocale();
  const hasMixedRPFormula =
    chartData.some((row) => usesEarnedRP(row.patch)) &&
    chartData.some((row) => !usesEarnedRP(row.patch));

  if (loading) {
    return <div className="h-32 rounded-md bg-[var(--color-surface)]" />;
  }

  if ((!stats || stats.totalGames === 0) && patchVersions.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-[var(--color-muted-foreground)]">
        <BarChart2 className="h-8 w-8 opacity-40" />
        <p className="text-[13px]">{t("noData")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3 sm:p-4">
      {hasMixedRPFormula ? (
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {locale === "ko"
            ? "12.4부터 평균 RP 산식이 바뀌어 이전 패치와 RP 증감을 직접 비교하지 않습니다."
            : locale === "ja"
              ? "12.4から平均RPの算出方法が変わったため、以前のパッチとのRP差は直接比較しません。"
              : locale === "zh-Hans"
                ? "12.4 起平均 RP 的计算方式已变更，因此不直接比较跨版本的 RP 变化。"
                : locale === "zh-Hant"
                  ? "12.4 起平均 RP 的計算方式已變更，因此不直接比較跨版本的 RP 變化。"
                  : "Average RP uses a different formula from 12.4, so RP changes across this boundary are not directly compared."}
        </p>
      ) : null}
      {/* 멀티 패치 트렌드 차트 */}
      {chartData.length < 2 ? (
        <div className="flex flex-col items-center gap-2 py-5 sm:py-6 text-[var(--color-muted-foreground)]">
          <BarChart2 className="h-8 w-8 opacity-40" />
          <p className="text-[13px]">{t("notEnoughData")}</p>
          <p className="text-xs">{t("minTwoPatches")}</p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
            {t("patchTrend")}
          </p>
          <PatchComparisonCharts
            chartData={chartData}
            selectedCode={selectedCode}
            winRateLabel={t("winRate")}
            averageRpLabel={t("averageRp")}
            expectedLabel={t("expected")}
          />
        </div>
      )}

      {/* 패치별 수치 테이블 */}
      {patchVersions.length > 0 && (
        <div className="overflow-x-auto -mx-1 scrollbar-thin">
          <table className="w-full text-xs min-w-[280px]">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[var(--color-muted-foreground)]">
                <th className="px-2 sm:px-3 py-1.5 sm:py-2 text-left text-xs font-medium">
                  {t("patch")}
                </th>
                <th className="px-2 sm:px-3 py-1.5 sm:py-2 text-right text-xs font-medium">
                  {t("averageRp")}
                </th>
                <th className="px-2 sm:px-3 py-1.5 sm:py-2 text-right text-xs font-medium">
                  {t("winRate")}
                </th>
              </tr>
            </thead>
            <tbody>
              {patchVersions.map((patch, i) => {
                const d = chartData.find((row) => row.patch === patch);
                const isCurrent = i === 0;
                return (
                  <tr
                    key={patch}
                    className={cn(
                      "border-b border-[var(--color-border)]/50 last:border-0",
                      isCurrent && "bg-[var(--color-surface-2)]"
                    )}
                  >
                    <td className="px-2 sm:px-3 py-1.5 text-left text-xs font-medium text-[var(--color-foreground)]">
                      {patch}
                      {isCurrent && (
                        <span className="ml-1 sm:ml-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          {t("current")}
                        </span>
                      )}
                    </td>
                    <td className="px-2 sm:px-3 py-1.5 text-right font-mono text-xs font-medium text-[var(--color-foreground)]">
                      {d ? d.averageRP.toFixed(1) : "—"}
                    </td>
                    <td
                      className={cn(
                        "px-2 sm:px-3 py-1.5 text-right font-mono text-xs font-medium",
                        !d
                          ? "text-[var(--color-muted-foreground)]"
                          : d.winRate > 12.5
                            ? "text-[var(--color-stat-up)]"
                            : "text-[var(--color-danger)]"
                      )}
                    >
                      {d ? `${d.winRate.toFixed(2)}%` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
