import powerCohort from "@/data/trio-power-cohort.json";

const { cohortSize, dayKillsDesc, minGames } = powerCohort;

export const TRIO_POWER_MIN_GAMES = minGames;

export function computeTrioDayPowerRanks(dayKills: number[]) {
  const ranks = dayKills.slice(0, dayKillsDesc.length).map((kills, day) => {
    const values = dayKillsDesc[day];
    // Find the first value at or below this score so ties share the higher rank.
    let start = 0;
    let end = values.length;
    while (start < end) {
      const middle = Math.floor((start + end) / 2);
      if (values[middle] > kills) {
        start = middle + 1;
      } else {
        end = middle;
      }
    }
    return Math.min(cohortSize, Math.max(1, start + 1));
  });

  return { ranks, cohortSize };
}
