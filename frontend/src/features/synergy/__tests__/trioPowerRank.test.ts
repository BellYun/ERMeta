import { describe, expect, it } from "vitest";
import powerCohort from "@/data/trio-power-cohort.json";
import { computeTrioDayPowerRanks } from "@/features/synergy/lib/trioPowerRank";

const { cohortSize, dayKillsDesc } = powerCohort;

describe("computeTrioDayPowerRanks", () => {
  it("ranks each day's cohort maximum first", () => {
    const maxima = dayKillsDesc.map(([max]) => max);
    expect(computeTrioDayPowerRanks(maxima)).toEqual({ ranks: [1, 1, 1, 1], cohortSize });
  });

  it("ranks each day's minimum last unless it is tied", () => {
    const minima = dayKillsDesc.map((values) => values[cohortSize - 1]);
    const firstMinimumRanks = dayKillsDesc.map((values, day) => values.indexOf(minima[day]) + 1);
    expect(computeTrioDayPowerRanks(minima).ranks).toEqual(firstMinimumRanks);
  });

  it("clamps scores below each day's minimum to the final rank", () => {
    const belowMinima = dayKillsDesc.map((values) => values[cohortSize - 1] - 1);
    expect(computeTrioDayPowerRanks(belowMinima).ranks).toEqual(Array(4).fill(cohortSize));
  });

  it("gives a late-game trio its best rank on day 4+", () => {
    const { ranks } = computeTrioDayPowerRanks([2.5, 2.0, 1.8, 1.8]);
    expect(ranks[3]).toBeLessThan(Math.min(...ranks.slice(0, 3)));
  });
});
