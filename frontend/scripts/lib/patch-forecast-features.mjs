const signs = { buff: 1, nerf: -1, rework: 0 };
const numberTokens = (text) =>
  (text.replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, "").match(/[+-]?(?:\d+(?:\.\d+)?|\.\d+)/g) ?? []).map(
    Number
  );

export function parseValueSummary(summary, changeType) {
  const before = [];
  const after = [];
  const missing = () => ({
    before,
    after,
    relativeChangePct: null,
    direction: signs[changeType],
    missing: true,
  });
  if (!summary) return missing();

  // Multiple labelled changes sometimes share a line, separated by a comma.
  const parts = summary.split(/[,;]\s+(?=[^,;]*(?:→|->))/);
  for (const part of parts) {
    const sides = part.split(/→|->/);
    if (sides.length !== 2) return missing();
    const left = numberTokens(sides[0]);
    const right = numberTokens(sides[1]);
    if (!left.length || left.length !== right.length) return missing();
    before.push(...left);
    after.push(...right);
  }
  // A change from zero has no finite relative magnitude.
  if (before.some((value) => value === 0)) return missing();
  const relativeChangePct =
    (before.reduce((sum, value, i) => sum + (after[i] - value) / Math.abs(value), 0) * 100) /
    before.length;
  return {
    before,
    after,
    relativeChangePct,
    direction: Math.sign(relativeChangePct),
    missing: false,
  };
}

const categories = {
  baseStat:
    /^(기본\s*(체력|방어력|공격력|이동 속도|공격 속도)|레벨\s*당|성장|최대 체력$|방어력$|공격력$)/,
  weaponMastery: /숙련도/,
  passive: /\([^)]*P\d*\)|패시브/,
  basicSkill: /\([^)]*[QWE]\d*\)|^[QWE]\s*[-·]/,
  ultimate: /\([^)]*R[QWE]?\d*\)|궁극기|^R\s*[-·]/,
  cooldown: /쿨다운|재사용\s*대기\s*시간/,
  ccDuration: /기절|속박|도발|에어본|둔화|지속\s*시간/,
};

const basicAmp = /기본\s*공격|공격\s*속도|치명타/;
const skillAmp = /스킬\s*증폭/;
const skillRatio =
  /계수|스킬\s*증폭|추가\s*공격력|최대\s*체력|잃은\s*체력|(?:공격력|방어력|체력)의\s*[\d.]+/;
const skillUtility = /쿨다운|재사용|지속|기절|속박|도발|에어본|둔화|이동\s*속도|사거리/;

function changedTerms(summary) {
  if (!summary) return "";
  // A flat damage change often repeats an identical scaling term on both sides.
  const [before, after] = summary.split(/→|->/);
  if (!after) return summary;
  return summary.replace(/\([^()]+\)/g, (term) =>
    before.includes(term) && after.includes(term) ? "" : term
  );
}

export function changeStrength(
  change,
  parsed = parseValueSummary(change.valueSummary, change.changeType)
) {
  const { relativeChangePct } = parsed;
  // Official polarity matters: e.g. a shorter cooldown is often a buff.
  return signs[change.changeType] * (1 + Math.log1p(Math.abs(relativeChangePct ?? 0) / 100));
}

export function directFeatures(changes) {
  const features = {
    buff: 0,
    nerf: 0,
    rework: 0,
    missingValue: 0,
    netStrength: 0,
    masteryBasicAmp: 0,
    masterySkillAmp: 0,
    skillRatioStrength: 0,
    skillUtilityStrength: 0,
    skillFlatStrength: 0,
    ...Object.fromEntries(Object.keys(categories).map((key) => [key, 0])),
  };
  for (const change of changes) {
    features[change.changeType]++;
    const parsed = parseValueSummary(change.valueSummary, change.changeType);
    features.missingValue += Number(parsed.missing);
    const strength = changeStrength(change, parsed);
    features.netStrength += strength;
    const { target } = change;
    const isSkill =
      categories.basicSkill.test(target) ||
      categories.ultimate.test(target) ||
      categories.passive.test(target) ||
      /\(D\d*\)|^[PD]\s*[-·]|무기 스킬/.test(target);
    const detail = [target, changedTerms(change.valueSummary), ...(change.description ?? [])].join(
      " "
    );
    // A weapon code can also scope a Q/W/E/R change to a single weapon.
    if (categories.weaponMastery.test(target) || (change.weaponMasteryCode != null && !isSkill)) {
      if (basicAmp.test(detail)) features.masteryBasicAmp += strength;
      if (skillAmp.test(detail)) features.masterySkillAmp += strength;
    } else if (isSkill) {
      const ratio = skillRatio.test(detail);
      const utility = skillUtility.test(detail);
      if (ratio) features.skillRatioStrength += strength;
      if (utility) features.skillUtilityStrength += strength;
      if (!ratio && !utility) features.skillFlatStrength += strength;
    }
    for (const [key, pattern] of Object.entries(categories)) {
      if (
        pattern.test(change.target) ||
        (key === "weaponMastery" && change.weaponMasteryCode != null)
      ) {
        features[key]++;
      }
    }
  }
  return features;
}

export function changesForWeapon(changes, bestWeapon, weaponCodesByName) {
  return changes.filter(({ target, description, weaponMasteryCode }) => {
    if (/핫픽스|hotfix/i.test([target, ...(description ?? [])].join(" "))) return false;
    // Earlier seasons stored the weapon name on mastery changes without a code.
    const masteryName = target.match(/^(.+?)\s+(?:무기\s+)?숙련도/)?.[1];
    const code = weaponMasteryCode ?? weaponCodesByName.get(masteryName?.replaceAll(" ", ""));
    return code == null || code === bestWeapon;
  });
}
