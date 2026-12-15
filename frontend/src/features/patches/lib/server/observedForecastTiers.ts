import "server-only";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { collapseWeaponAgnosticRows } from "@/features/character/lib/weaponAgnostic";
import { buildHomeMetaStats } from "@/features/home/lib/homeMetaSnapshot";
import {
  buildHomeMetaView,
  DEFAULT_HOME_TIER,
  HOME_BASE_TIERS,
  isHomeMetaTargetReady,
} from "@/features/home/lib/homeMetaShared";
import {
  assignTier,
  computeMetaScores,
  getMetaRankingKey,
} from "@/features/rankings/components/utils";
import type { SnapshotStatRow } from "@/features/season-recap/lib/seasonSnapshot";
import { readSnapshotStatRows } from "@/features/season-recap/lib/server/seasonSnapshot";

export interface ObservedTier {
  tier: "S" | "A" | "B" | "C" | "D";
  games: number;
  /** 다이아+ 기준 지표 — 예측 데이터(winRate·top3Rate·pickRate·averageRP)와 같은 단위 */
  winRate: number;
  top3Rate: number;
  pickRate: number;
  averageRP: number;
}

export interface ObservedForecastTiers {
  patch: string;
  /** `${characterNum}:${bestWeapon}` → 실측 티어 (랭킹 페이지와 같은 메타점수·티어 기준) */
  tiers: Record<string, ObservedTier>;
  collectedGames: number;
  ready: boolean;
  /** 데이터 기준 시각 (ISO). 스냅샷이면 null */
  updatedAt: string | null;
}

const BASE_TIERS = new Set<string>(HOME_BASE_TIERS);

/**
 * 패치의 실측 다이아+ 통계를 읽는다.
 * 1) 시즌 스냅샷에 병합돼 있으면 그것을 쓰고, 2) 없으면 로컬 수집 번들(public/data/{patch})을 쓴다.
 * 둘 다 없으면 null — 화면에서는 실측 칸을 숨긴다.
 */
async function loadObservedRows(
  patch: string
): Promise<{ rows: SnapshotStatRow[]; updatedAt: string | null } | null> {
  const snapshotRows = await readSnapshotStatRows(patch).catch(() => []);
  if (snapshotRows.length > 0) return { rows: snapshotRows, updatedAt: null };

  const file = join(process.cwd(), "public/data", patch, "character-season-bundle.json");
  try {
    const [source, info] = await Promise.all([readFile(file, "utf8"), stat(file)]);
    const bundle = JSON.parse(source) as { patchVersion?: string; stats?: SnapshotStatRow[] };
    if (bundle.patchVersion !== patch || !Array.isArray(bundle.stats)) return null;
    return { rows: bundle.stats, updatedAt: info.mtime.toISOString() };
  } catch {
    return null;
  }
}

const cache = new Map<string, Promise<ObservedForecastTiers | null>>();

async function buildObservedForecastTiers(patch: string): Promise<ObservedForecastTiers | null> {
  const loaded = await loadObservedRows(patch);
  if (!loaded) return null;
  const baseRows = loaded.rows.filter(
    (row) => BASE_TIERS.has(row.tier) && row.patchVersion === patch && row.totalGames > 0
  );
  if (baseRows.length === 0) return null;

  const stats = buildHomeMetaStats(
    patch,
    null,
    collapseWeaponAgnosticRows(baseRows, (row) => row.tier),
    []
  );
  const { rankings } = buildHomeMetaView(stats, DEFAULT_HOME_TIER).rankingData;
  const scores = computeMetaScores(rankings);
  const tiers: Record<string, ObservedTier> = {};
  for (const row of rankings) {
    tiers[`${row.characterNum}:${row.bestWeapon}`] = {
      tier: assignTier(scores.get(getMetaRankingKey(row)) ?? 0),
      games: row.totalGames,
      winRate: row.winRate,
      top3Rate: row.top3Rate,
      pickRate: row.pickRate,
      averageRP: row.averageRP,
    };
  }
  const collectedGames = stats.collectedGames ?? 0;
  return {
    patch,
    tiers,
    collectedGames,
    ready: isHomeMetaTargetReady(collectedGames),
    updatedAt: loaded.updatedAt,
  };
}

export function getObservedForecastTiers(patch: string): Promise<ObservedForecastTiers | null> {
  const cached = cache.get(patch);
  if (cached) return cached;
  const request = buildObservedForecastTiers(patch).catch(() => null);
  cache.set(patch, request);
  return request;
}
