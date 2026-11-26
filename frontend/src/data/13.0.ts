import type { ChangeType, CharacterPatchNote, PatchChange } from "./10.1";

// Official 2026-11-12 Lumia Island balance changes. Mode-specific modifiers are excluded.
// https://playeternalreturn.com/posts/news/3949?hl=ko-KR (Part 2)
// https://playeternalreturn.com/posts/news/3948?hl=ko-KR (Part 1)
const change = (
  target: string,
  changeType: ChangeType,
  valueSummary: string,
  weaponMasteryCode?: number
): PatchChange => ({ target, changeType, valueSummary, description: [], weaponMasteryCode });

const note = (characterCode: number, changes: PatchChange[]): CharacterPatchNote => ({
  characterCode,
  patch: "13.0",
  changes,
});

export const PATCH_NOTES: CharacterPatchNote[] = [
  note(81, [
    change("권총 숙련도 · 레벨당 공격 속도", "buff", "3.5% → 4%", 9),
    change("K.O.(P) · 중첩당 피해량", "buff", "4/8/12(+스킬 증폭의 3%) → 5/10/15(+스킬 증폭의 3%)"),
  ]), // 니아
  note(37, [change("단검 숙련도 · 레벨당 기본 공격 증폭", "nerf", "2.1% → 2%", 15)]), // 다니엘
  note(90, [change("레벨당 체력", "nerf", "81 → 78")]), // 루치아
  note(22, [
    change("청소 완료(P) · 영웅 보급 상자 중첩", "buff", "4 → 5"),
    change("청소 완료(P) · 전설 이상 보급 상자 중첩", "buff", "6 → 7"),
  ]), // 루크
  note(53, [change("지각변동(R) · 피해량", "buff", "150/300/450(+공격력의 70%) → 150/300/450(+공격력의 85%)")]), // 마커스
  note(77, [
    change("아르카나 숙련도 · 레벨당 스킬 증폭", "nerf", "4.1% → 4%", 24),
    change("경운(E) · 피해량", "nerf", "60/90/120/150/180(+스킬 증폭의 55%) → 60/85/110/135/160(+스킬 증폭의 55%)"),
  ]), // 유민
  note(80, [
    change("양자 얽힘(W) · 다른 가능성 최소 체력 회복량", "buff", "40/50/60/70/80(+공격력의 60%) → 40/50/60/70/80(+공격력의 70%)"),
    change(
      "양자 얽힘(W) · 다른 가능성 최대 체력 회복량",
      "buff",
      "60/75/90/105/120(+공격력의 90%) → 60/75/90/105/120(+공격력의 105%)"
    ),
  ]), // 이슈트반
];
