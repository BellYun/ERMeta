// 특성 그룹별 전체 코드 목록
// getTraitGroup 분류 규칙에 따라 배치 (70107xx→혼돈, 71108xx→지원)
// 서브는 슬롯별 4개씩 묶임 (각 슬롯에서 1개 선택)

export type TraitGroup = "havoc" | "fortification" | "support" | "chaos" | "unknown";

export const TRAIT_CORES: Record<TraitGroup, number[]> = {
  havoc: [7000201, 7000401, 7000601, 7000701],
  fortification: [7100101, 7100201, 7100401, 7100501],
  support: [7211301, 7200201, 7200301, 7200501],
  chaos: [7300101, 7300201, 7000501, 7300301],
  unknown: [],
};

// [슬롯1 4개, 슬롯2 4개]
export const TRAIT_SUBS_SLOT1: Record<TraitGroup, number[]> = {
  havoc: [7010501, 7010901, 7011001, 7011501],
  fortification: [7110101, 7111001, 7110701, 7111101],
  support: [7211001, 7210101, 7211401, 7200101],
  chaos: [7310201, 7010701, 7310401, 7310601],
  unknown: [],
};

export const TRAIT_SUBS_SLOT2: Record<TraitGroup, number[]> = {
  havoc: [7011101, 7011201, 7011301, 7011401],
  fortification: [7110401, 7110601, 7110201, 7111201],
  support: [7210401, 7211101, 7210801, 7110801],
  chaos: [7310101, 7310301, 7310501, 7310701],
  unknown: [],
};

const TRAIT_ICON_CODES = new Set(
  [TRAIT_CORES, TRAIT_SUBS_SLOT1, TRAIT_SUBS_SLOT2].flatMap((slots) => Object.values(slots).flat())
);

export function hasTraitIcon(code: number): boolean {
  return TRAIT_ICON_CODES.has(code);
}

export function getTraitGroup(code: number | null): TraitGroup {
  if (code == null) return "unknown";
  if (code === 7000501) return "chaos"; // 벽력: 혼돈 메인 특성
  const sub = Math.floor(code / 100);
  if (sub === 70107) return "chaos";
  if (sub === 71108) return "support";
  const prefix = Math.floor(code / 100000);
  if (prefix === 70) return "havoc";
  if (prefix === 71) return "fortification";
  if (prefix === 72) return "support";
  if (prefix === 73) return "chaos";
  return "unknown";
}
