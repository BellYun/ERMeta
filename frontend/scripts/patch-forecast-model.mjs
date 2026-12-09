import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  consecutive,
  createDataset,
  indirectChangeCatalog,
  getMetaRankingKey,
  hasComparableRP,
} from "./lib/patch-forecast-dataset.mjs";
import { predictRows, trainModel } from "./lib/patch-forecast-model-core.mjs";
import { loadSource, readJson } from "./lib/patch-forecast-source.mjs";

const defaultPatches = ["12.3", "12.4", "12.5", "12.6", "12.7"];
const tierRank = { D: 0, C: 1, B: 2, A: 3, S: 4 };
const errorTargets = ["deltaWinRate", "deltaPickRate", "deltaAverageRP"];
const scopes = ["전체", "직접", "정성 공통"];
const usage = [
  "node scripts/patch-forecast-model.mjs backtest [--eval-patches 12.3,12.4,12.5,12.6,12.7] [--tier-scale app|task]",
  "node scripts/patch-forecast-model.mjs predict --patch <version> [--prev <version>] [--items <jsonPath>] [--out <jsonPath>] [--md <markdownPath>] [--tier-scale app|task]",
].join("\n");

function accuracy(rows) {
  let exact = 0,
    withinOne = 0,
    moved = 0,
    correctDirection = 0;
  const errors = Object.fromEntries(errorTargets.map((key) => [key, []]));
  for (const { actual, predicted } of rows) {
    const observed = tierRank[actual.next.tier];
    const previous = tierRank[actual.prev.tier];
    const forecast = tierRank[predicted.tierMid];
    exact += Number(observed === forecast);
    withinOne += Number(Math.abs(observed - forecast) <= 1);
    if (observed !== previous) {
      moved++;
      correctDirection += Number(Math.sign(observed - previous) === Math.sign(forecast - previous));
    }
    for (const key of errorTargets) {
      if (actual.targets[key] != null && predicted.delta?.[key] != null) {
        errors[key].push(predicted.delta[key] - actual.targets[key]);
      }
    }
  }
  const pct = (n, total) => (total ? (n * 100) / total : null);
  return {
    n: rows.length,
    exact: pct(exact, rows.length),
    withinOne: pct(withinOne, rows.length),
    moved,
    direction: pct(correctDirection, moved),
    errors: Object.fromEntries(
      errorTargets.map((key) => {
        const values = errors[key];
        return [
          key,
          {
            n: values.length,
            mae: values.length
              ? values.reduce((sum, e) => sum + Math.abs(e), 0) / values.length
              : null,
            rmse: values.length
              ? Math.sqrt(values.reduce((sum, e) => sum + e * e, 0) / values.length)
              : null,
          },
        ];
      })
    ),
  };
}

function fold(dataset, patch) {
  const prev = dataset.baseline(patch);
  const model = trainModel(dataset.trainingBefore(patch), patch);
  const forecasts = predictRows(model, dataset.inputs(patch, prev), dataset.tierForScore, false);
  const ridge = new Map(forecasts.map((row) => [getMetaRankingKey(row), row]));
  const { getPatchTierForecasts } = loadSource("data/patch-tier-forecasts.ts");
  const manual = new Map(
    getPatchTierForecasts(patch).map((row) => [
      getMetaRankingKey({ characterNum: row.characterCode, bestWeapon: row.weaponCode }),
      row,
    ])
  );
  const zero = Object.fromEntries(errorTargets.map((key) => [key, 0]));
  // Join outcomes only after forecasting the complete pre-patch roster.
  return dataset.observations(patch).map((actual) => {
    const key = getMetaRankingKey(actual.prev);
    return {
      actual,
      Naive: { tierMid: actual.prev.tier, delta: zero },
      Ridge: ridge.get(key),
      Manual: manual.get(key),
    };
  });
}

function summary(patch, rows) {
  return scopes.flatMap((scope) => {
    const selected = rows.filter(
      (row) =>
        scope === "전체" ||
        (scope === "직접" && row.actual.direct) ||
        (scope === "정성 공통" && row.Manual)
    );
    return ["Naive", "Ridge", "Manual"].map((model) => ({
      patch,
      scope,
      model,
      ...accuracy(
        selected
          .filter((row) => row[model])
          .map((row) => ({
            actual: row.actual,
            predicted: row[model],
          }))
      ),
    }));
  });
}

export function runBacktest(dataset, patches = defaultPatches) {
  const all = [],
    results = [];
  for (const patch of new Set(patches)) {
    const rows = fold(dataset, patch);
    all.push(...rows);
    results.push(...summary(patch, rows));
  }
  return [...results, ...summary("합계", all)];
}

export function forecast(dataset, patch, previous, itemChanges = []) {
  const prevPatch = dataset.baseline(patch, previous);
  const catalog = indirectChangeCatalog(patch, itemChanges);
  const inputs = dataset.inputs(patch, prevPatch, itemChanges, catalog);
  const history = dataset.trainingBefore(patch, prevPatch);
  const model = trainModel(history, patch);
  const predictions = predictRows(model, inputs, dataset.tierForScore);
  return {
    patch,
    prevPatch,
    snapshotVersion: dataset.version,
    tierScale: dataset.tierScale,
    ridgeLambda: model.lambda,
    consecutive: consecutive(prevPatch, patch),
    comparableRP: hasComparableRP(patch, prevPatch),
    trainingPatches: [...new Set(history.map((row) => row.patch))],
    trainingSamples: Object.fromEntries(
      Object.entries(model.models).map(([key, fit]) => [key, fit?.samples ?? 0])
    ),
    tierResidualSD: model.models.deltaMetaScore.residualSD,
    indirectChanges: catalog.changes,
    predictions,
  };
}

const number = (value, digits = 2) => (value == null ? "—" : value.toFixed(digits));
function backtestTable(results, tierScale) {
  const lines = [
    `티어 기준 ${tierScale} · DIAMOND_PLUS`,
    "실제 티어가 이동한 행에서 상승·하락 방향을 평가합니다. 합계는 평가 행을 합산한 값입니다.",
    "정성 공통은 기록된 티어 예측과 관측값이 모두 있는 행입니다. 정성 예측의 수치 오차는 산출할 수 없습니다.",
    "승률·픽률 오차 단위는 %p입니다. 12.4는 RP 산식 전환으로 RP 오차 집계에서 제외합니다.",
    "",
    "| 패치 | 범위 | 모델 | n | Exact % | ±1 % | 방향 % (이동 n) | 승률 MAE/RMSE | 픽률 MAE/RMSE | RP MAE/RMSE (n) |",
    "|---|---|---|---:|---:|---:|---:|---:|---:|---:|",
  ];
  for (const row of results) {
    const errors = errorTargets.map((key) => {
      const err = row.errors[key];
      if (!err.n) return "—";
      return (
        number(err.mae, 3) +
        "/" +
        number(err.rmse, 3) +
        (key === "deltaAverageRP" ? ` (${err.n})` : "")
      );
    });
    lines.push(
      "| " +
        [
          row.patch,
          row.scope,
          row.model,
          row.n,
          number(row.exact),
          number(row.withinOne),
          `${number(row.direction)} (${row.moved})`,
          ...errors,
        ].join(" | ") +
        " |"
    );
  }
  return lines.join("\n");
}

export function forecastMarkdown(report) {
  const lines = [
    `# ${report.patch} 패치 예상 지표`,
    "",
    `직전 지표 ${report.prevPatch} · DIAMOND_PLUS · 티어 기준 ${report.tierScale} · 학습 ${report.trainingSamples.deltaMetaScore}행 · 스냅샷 ${report.snapshotVersion}`,
    `승률·Top3·픽률은 %이며 변화량은 %p입니다. 티어 범위는 Δ메타점수 학습 잔차 ±1σ(${number(report.tierResidualSD)})입니다.`,
    "기여도는 보조 Δ메타점수 회귀식의 상위 항입니다. 중앙 티어는 네 지표의 예측 분포로 계산합니다.",
  ];
  if (!report.comparableRP)
    lines.push(
      "RP 산식 전환으로 평균 RP 예측을 생략하고 티어 계산에는 직전 패치 RP를 사용했습니다."
    );
  if (report.comparableRP && !report.trainingSamples.deltaAverageRP) {
    lines.push("같은 RP 산식의 이전 학습 사례가 없어 평균 RP는 직전 값을 유지합니다.");
  }
  if (!report.consecutive)
    lines.push(
      `기준 패치(${report.prevPatch})와 목표 패치 사이에 공백이 있습니다. 중간 패치 변경은 반영되지 않습니다.`
    );
  lines.push(
    "",
    "| 실험체/무기 | 직접 변경 | 승률 (Δ) | Top3 (Δ) | 픽률 (Δ) | 평균 RP (Δ) | 직전 → 하한/중앙/상한 | Δ메타점수 기여도 | 유사 사례 (패치 실험체/무기, Δ승률, ΔRP, 티어) |",
    "|---|---|---:|---:|---:|---:|---|---|---|"
  );
  for (const p of report.predictions) {
    const pair = (metric, target) =>
      p.expected[metric] == null
        ? "—"
        : `${number(p.expected[metric])} (${number(p.delta[target])})`;
    const factors = p.topFactors.deltaMetaScore.map(
      (f) => `${f.feature} ${number(f.contribution)}`
    );
    const analogs = p.analogs.map(
      (a) =>
        `${a.patch} ${a.characterNum}/${a.bestWeapon}, ${number(a.deltaWinRate)}, ${number(a.deltaAverageRP)}, ${a.prevTier}→${a.nextTier}`
    );
    lines.push(
      "| " +
        [
          `${p.characterNum}/${p.bestWeapon}`,
          p.direct ? "예" : "아니오",
          pair("winRate", "deltaWinRate"),
          pair("top3Rate", "deltaTop3Rate"),
          pair("pickRate", "deltaPickRate"),
          pair("averageRP", "deltaAverageRP"),
          `${p.prevTier} → ${p.tierLow}/${p.tierMid}/${p.tierHigh}`,
          factors.join(", "),
          analogs.join("<br>"),
        ].join(" | ") +
        " |"
    );
  }
  return lines.join("\n") + "\n";
}

function main([command, ...args]) {
  if (!["backtest", "predict"].includes(command)) throw new Error(usage);
  const keys = command === "backtest" ? ["eval-patches"] : ["patch", "prev", "items", "out", "md"];
  const { values } = parseArgs({
    args,
    options: Object.fromEntries([...keys, "tier-scale"].map((k) => [k, { type: "string" }])),
  });
  const dataset = createDataset(values["tier-scale"]);
  if (command === "backtest") {
    const patches =
      values["eval-patches"]?.split(",").map((patch) => patch.trim()) ?? defaultPatches;
    process.stdout.write(backtestTable(runBacktest(dataset, patches), dataset.tierScale) + "\n");
    return;
  }
  if (!values.patch) throw new Error(usage);
  if (values.out && values.md && resolve(values.out) === resolve(values.md))
    throw new Error("Use distinct JSON and Markdown paths.");
  const items = values.items === undefined ? [] : readJson(values.items);
  const report = forecast(dataset, values.patch, values.prev, items);
  const json = JSON.stringify(report, null, 2) + "\n";
  if (values.out) writeFileSync(values.out, json);
  else process.stdout.write(json);
  if (values.md) writeFileSync(values.md, forecastMarkdown(report));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
  }
}
