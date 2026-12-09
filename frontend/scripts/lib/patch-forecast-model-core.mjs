import {
  comparePatches,
  hasComparableRP,
  metrics,
  rankMetrics,
} from "./patch-forecast-dataset.mjs";

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const dot = (left, right) => left.reduce((sum, value, i) => sum + value * right[i], 0);
const rates = ["winRate", "top3Rate", "pickRate"];

function fitScaler(vectors) {
  const means = vectors[0].map((_, i) => mean(vectors.map((row) => row[i])));
  const scales = means.map((m, i) => Math.sqrt(mean(vectors.map((row) => (row[i] - m) ** 2))));
  return (row) => row.map((value, i) => (scales[i] > 1e-12 ? (value - means[i]) / scales[i] : 0));
}

// Gauss–Jordan with partial pivoting on the augmented normal equations.
function solve(matrix) {
  const size = matrix.length;
  for (let col = 0; col < size; col++) {
    let pivot = col;
    for (let i = col + 1; i < size; i++) {
      if (Math.abs(matrix[i][col]) > Math.abs(matrix[pivot][col])) pivot = i;
    }
    [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
    const divisor = matrix[col][col];
    if (Math.abs(divisor) < 1e-12) throw new Error("Singular ridge system");
    for (let j = col; j <= size; j++) matrix[col][j] /= divisor;
    for (let i = 0; i < size; i++) {
      if (i === col) continue;
      const factor = matrix[i][col];
      for (let j = col; j <= size; j++) matrix[i][j] -= factor * matrix[col][j];
    }
  }
  return matrix.map((row) => row[size]);
}

export function fitRidge(vectors, values, lambda = 10) {
  if (!vectors.length || vectors.length !== values.length) throw new Error("Missing ridge samples");
  const standardize = fitScaler(vectors);
  const x = vectors.map(standardize);
  const size = x[0].length;
  const intercept = mean(values);
  const matrix = Array.from({ length: size }, () => new Float64Array(size + 1));
  for (let i = 0; i < x.length; i++) {
    for (let j = 0; j < size; j++) {
      for (let k = j; k < size; k++) matrix[j][k] += x[i][j] * x[i][k];
      matrix[j][size] += x[i][j] * (values[i] - intercept);
    }
  }
  for (let j = 0; j < size; j++) {
    matrix[j][j] += lambda;
    for (let k = 0; k < j; k++) matrix[j][k] = matrix[k][j];
  }
  const weights = solve(matrix);
  const predict = (row) => intercept + dot(weights, standardize(row));
  const residualSD = Math.sqrt(
    mean(x.map((row, i) => (values[i] - intercept - dot(weights, row)) ** 2))
  );
  return { weights, intercept, standardize, predict, residualSD, samples: values.length };
}

export function trainModel(history, targetPatch, lambda) {
  if (!history.length) throw new Error("No completed earlier patch pairs for training");
  // On the 11.4–11.7 and 12.2 folds, the ranged mastery interaction with λ=500
  // matched the best direct (100/198) and overall (283/568) exact counts.
  const validated = history.some((row) => comparePatches(row.patch, "12.2") >= 0);
  const penalty = lambda ?? (validated ? 500 : 10);
  // Retrospective forecasts with an earlier cutoff cannot use the selected interaction yet.
  const names = Object.keys(history[0].features).filter(
    (name) => validated || lambda != null || name !== "roleRangersMasteryBasicAmp"
  );
  const vector = (features) => names.map((name) => features[name]);
  const vectors = history.map((row) => vector(row.features));
  const models = {};
  for (const target of Object.values(metrics)) {
    const trainingTarget = target === "deltaAverageRP" ? "excessDeltaRP" : target;
    const x = [];
    const y = [];
    for (const [i, row] of history.entries()) {
      if (row.targets[trainingTarget] == null) continue;
      if (target === "deltaAverageRP" && !hasComparableRP(targetPatch, row.patch)) continue;
      x.push(vectors[i]);
      y.push(row.targets[trainingTarget]);
    }
    models[target] = x.length ? fitRidge(x, y, penalty) : null;
  }
  const standardize = models.deltaMetaScore.standardize;
  const analogs = history.map((row, i) => ({ row, z: standardize(vectors[i]) }));
  return { models, names, vector, standardize, analogs, lambda: penalty };
}

function nearest(model, vector, role = null) {
  const z = model.standardize(vector);
  // Prefer three same-role cases. Only score other roles when they can fill an empty slot.
  const peers = role ? model.analogs.filter(({ row }) => row.role === role) : [];
  const candidates = peers.length >= 3 ? peers : model.analogs;
  const scored = candidates
    .map(({ row, z: other }) => ({
      row,
      distance: Math.sqrt(z.reduce((sum, value, i) => sum + (value - other[i]) ** 2, 0)),
    }))
    .sort((a, b) => {
      const rolePriority = role ? Number(b.row.role === role) - Number(a.row.role === role) : 0;
      return rolePriority || a.distance - b.distance;
    });
  return scored.slice(0, 3).map(({ row, distance }) => ({
    patch: row.patch,
    characterNum: row.prev.characterNum,
    bestWeapon: row.prev.bestWeapon,
    distance,
    deltaWinRate: row.targets.deltaWinRate,
    deltaAverageRP: row.targets.deltaAverageRP,
    prevTier: row.prev.tier,
    nextTier: row.next.tier,
  }));
}

function topFactors(fit, vector, names) {
  return fit
    .standardize(vector)
    .map((value, i) => ({ feature: names[i], contribution: value * fit.weights[i] }))
    .filter((factor) => factor.contribution !== 0)
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .slice(0, 3);
}

export function predictRows(model, inputs, tierForScore, explain = true) {
  const projected = inputs.map(({ prev, features, patch, prevPatch }) => {
    const vector = model.vector(features);
    const row = { characterNum: prev.characterNum, bestWeapon: prev.bestWeapon };
    for (const metric of rates) {
      row[metric] = Math.max(
        0,
        Math.min(100, prev[metric] + model.models[metrics[metric]].predict(vector))
      );
    }
    row.top3Rate = Math.max(row.winRate, row.top3Rate);
    // At the RP definition break, retain the prior RP ordering for scoring only.
    row.averageRP = prev.averageRP;
    if (hasComparableRP(patch, prevPatch) && model.models.deltaAverageRP) {
      // The fit predicts excess RP. Assume zero pool-wide drift for the unseen patch.
      row.averageRP += model.models.deltaAverageRP.predict(vector);
    }
    return row;
  });
  const totalPickRate = projected.reduce((sum, row) => sum + row.pickRate, 0);
  for (const row of projected)
    row.pickRate = totalPickRate > 0 ? (100 * row.pickRate) / totalPickRate : 0;

  return rankMetrics(projected, tierForScore).map((ranked, i) => {
    const { prev, features, direct, patch, prevPatch } = inputs[i];
    const { characterNum, bestWeapon, tier, ...expected } = ranked;
    const rpComparable = hasComparableRP(patch, prevPatch);
    if (!rpComparable) expected.averageRP = null;
    const delta = Object.fromEntries(
      Object.entries(metrics).map(([metric, target]) => [
        target,
        expected[metric] == null ? null : expected[metric] - prev[metric],
      ])
    );
    const sigma = model.models.deltaMetaScore.residualSD;
    const prediction = {
      characterNum,
      bestWeapon,
      direct,
      prevTier: prev.tier,
      expected,
      delta,
      tierLow: tierForScore(expected.metaScore - sigma),
      tierMid: tier,
      tierHigh: tierForScore(expected.metaScore + sigma),
    };
    if (explain) {
      const { tier, winRate, top3Rate, pickRate, averageRP, totalGames } = prev;
      prediction.indirect = inputs[i].indirect;
      prediction.prev = { tier, winRate, top3Rate, pickRate, averageRP, totalGames };
      const vector = model.vector(features);
      // The auxiliary delta-score fit explains score movement; mid-tier itself
      // comes from the cross-sectional distribution of the four projected metrics.
      prediction.ridgeDeltaMetaScore = model.models.deltaMetaScore.predict(vector);
      prediction.topFactors = Object.fromEntries(
        Object.entries(model.models).map(([key, fit]) => [
          key,
          !fit || (key === "deltaAverageRP" && !rpComparable)
            ? []
            : topFactors(fit, vector, model.names),
        ])
      );
      prediction.analogs = nearest(model, vector, inputs[i].role);
    }
    return prediction;
  });
}
