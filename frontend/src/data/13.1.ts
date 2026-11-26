import type { ChangeType, CharacterPatchNote, PatchChange } from "./10.1";

// Official 2026-11-19 Lumia Island balance changes. Mode-specific modifiers are excluded.
// https://playeternalreturn.com/posts/news/3969?hl=ko-KR
const change = (
  target: string,
  changeType: ChangeType,
  valueSummary: string,
  weaponMasteryCode?: number
): PatchChange => ({ target, changeType, valueSummary, description: [], weaponMasteryCode });

const note = (characterCode: number, changes: PatchChange[]): CharacterPatchNote => ({
  characterCode,
  patch: "13.1",
  changes,
});

export const PATCH_NOTES: CharacterPatchNote[] = [
  note(76, [change("그릇된 집착(E) · 돌진 속도", "nerf", "15m/s → 14m/s")]), // 가넷
  note(85, [
    change("다운버스트(R) · 사거리", "buff", "5m → 5.5m"),
    change("다운버스트(R) · 에어본 지속 시간", "buff", "0.8초 → 1초"),
  ]), // 미르카
  note(84, [change("시프트 러시(D) · 연계 피해 공격력 계수", "nerf", "70/90/110/130% → 65/85/105/125%")]), // 블레어
  note(15, [
    change("윌슨! 도와줘(Q) · 경로 피해량", "buff", "40/50/60/70/80(+스킬 증폭의 35%) → 40/50/60/70/80(+스킬 증폭의 40%)"),
  ]), // 시셀라
  note(5, [change("암기 숙련도 · 레벨당 스킬 증폭", "buff", "4% → 4.2%", 6)]), // 자히르
  note(70, [change("암기 숙련도 · 레벨당 공격 속도", "nerf", "3.7% → 3.4%", 6)]), // 츠바메
  note(87, [
    change("진실의 거울 / 거짓의 거울(W) · 강화된 단죄의 섬광 적중 시 쿨다운 감소", "nerf", "20/25/30% → 15/20/25%"),
    change("진실의 거울 / 거짓의 거울(W) · 쿨다운", "nerf", "6초 → 7초"),
  ]), // 코렐라인
  note(3, [
    change("플레슈(R) · 1타와 2타 피해량", "buff", "100/160/220(+스킬 증폭의 45%) → 100/160/220(+스킬 증폭의 50%)"),
  ]), // 피오라
  note(7, [change("도그파이트(P) · 활성화에 필요한 중첩 수", "buff", "10/9/8 → 9/8/7")]), // 현우
];
