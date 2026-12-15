import type { CharacterRankingData } from "@/features/rankings/lib/ranking";

/**
 * 떡상 실험체: 직전 패치 대비 승률이 의미 있게 오른 실험체(무기 단위).
 *
 * 기준 (2026-12-15 합의)
 * - 이번 패치 표본: 추정 전체 매치 수의 10% 이상 (기존 꿀챔 기준과 동일, 13.3 기준 약 2,100판)
 * - 승률 상승폭 ≥ +1.0%p
 * - 상승폭이 두 패치 표본 오차를 합친 값의 2배 이상 (z ≥ 2, 우연한 흔들림 제외)
 */
export const RISING_MIN_WIN_RATE_DELTA = 1;
export const RISING_MIN_Z = 2;
const PLAYERS_PER_MATCH = 24;
const MIN_MATCH_RATIO = 0.1;

export interface RisingWinRateRow {
  characterNum: number;
  bestWeapon: number;
  totalGames: number;
  winRate: number;
  previousWinRate: number;
  winRateDelta: number;
  zScore: number;
  /** 평균 RP(입장료 차감)와 직전 패치 값 — 카드에 근거 숫자로 함께 보여준다 */
  averageRP: number;
  previousAverageRP: number;
}

export function risingKey(row: Pick<CharacterRankingData, "characterNum" | "bestWeapon">) {
  return `${row.characterNum}:${row.bestWeapon}`;
}

export function getRisingMinGames(rankings: readonly CharacterRankingData[]): number {
  const totalGames = rankings.reduce((sum, row) => sum + (row.totalGames ?? 0), 0);
  return Math.ceil((totalGames / PLAYERS_PER_MATCH) * MIN_MATCH_RATIO);
}

/** 기준을 통과한 실험체를 승률 상승폭 순으로 돌려준다. */
export function findRisingWinRate(
  rankings: readonly CharacterRankingData[],
  previousRankings: readonly CharacterRankingData[]
): RisingWinRateRow[] {
  if (rankings.length === 0 || previousRankings.length === 0) return [];

  const previous = new Map(previousRankings.map((row) => [risingKey(row), row]));
  const minGames = getRisingMinGames(rankings);
  const rows: RisingWinRateRow[] = [];

  for (const curr of rankings) {
    if (curr.totalGames < minGames) continue;
    const prev = previous.get(risingKey(curr));
    if (!prev || prev.totalGames <= 0) continue;

    const winRateDelta = curr.winRate - prev.winRate;
    if (winRateDelta < RISING_MIN_WIN_RATE_DELTA) continue;

    const p1 = curr.winRate / 100;
    const p0 = prev.winRate / 100;
    const standardError = Math.sqrt(
      (p1 * (1 - p1)) / curr.totalGames + (p0 * (1 - p0)) / prev.totalGames
    );
    const zScore = standardError > 0 ? (p1 - p0) / standardError : 0;
    if (zScore < RISING_MIN_Z) continue;

    rows.push({
      characterNum: curr.characterNum,
      bestWeapon: curr.bestWeapon,
      totalGames: curr.totalGames,
      winRate: curr.winRate,
      previousWinRate: prev.winRate,
      winRateDelta,
      zScore,
      averageRP: curr.averageRP,
      previousAverageRP: prev.averageRP,
    });
  }

  rows.sort((a, b) => b.winRateDelta - a.winRateDelta);
  return rows;
}
