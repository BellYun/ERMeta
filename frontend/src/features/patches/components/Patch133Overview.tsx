import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { PATCH_13_3_SOURCE } from "@/data/13.3";
import { IndirectSystemsSection } from "@/features/patches/components/IndirectSystemsSection";
import { type ForecastCopy, getForecastAnalysis } from "@/features/patches/lib/forecastAnalysis";
import { patchDataLanguage, type RouteLocale } from "@/i18n/routing";
import { localizeRoutePath } from "@/shared/lib/seoLocales";
import { getStaticTranslator } from "@/shared/lib/staticIntl";

const heading =
  "text-xl font-bold tracking-tight text-[var(--color-foreground)] [overflow-wrap:anywhere]";
const muted = "text-sm leading-6 text-[var(--color-muted-foreground)]";
const section = "min-w-0 scroll-mt-24 space-y-5 border-t border-[var(--color-border)] pt-6";

const SYSTEM_HIGHLIGHTS = [
  {
    title: "갬빗 재적용 (시즌 13)",
    text: "아이언~다이아몬드2 구간에 매주 목요일 05:00(KST) 불릿이 지급되며 메테오라이트 이상은 참여할 수 없습니다. 닷지 시 선언 상태(1회차) 또는 2회차부터 갬빗 참여 기회가 차감됩니다.",
  },
  {
    title: "최상위 큐 매치메이킹 제한",
    text: "아시아 서버 랭크 대전 최상위 큐는 미스릴 이상으로, 북미 서버는 다이아몬드 4 이상으로 제한됩니다.",
  },
  {
    title: "리플레이 타임라인 마커",
    text: "빈사·사망·부활(크레딧 부활) 시점이 팀 색상 마커로 표시되며, 마우스 오버 시 앞뒤 5초 사건을 확인하고 클릭해 해당 시점으로 이동할 수 있습니다.",
  },
  {
    title: "커뮤니티·박스·야생동물 개선",
    text: "커뮤니티 오프라인 전환, 글로리 토큰 박스 누적 개봉 보상 UI, 전술 스킬 모드별 탭 구분이 추가되며 멧돼지의 초기 5레벨 등장 빈도가 줄어듭니다.",
  },
] as const;

const FIXES_13_3 = [
  "크리티컬 블로우 발동 시 효과음 및 회복 연출이 출력되지 않던 문제 수정",
  "에키온 VF 폭주 데스애더 상태에서 VF 안정화(D) 사용 중 독사의 진노(R) 시전 시 무기 스킬 효과가 적용되지 않던 문제 수정",
  "루프 카드키 - γ를 연구실 입장이 불가능한 5일 차 낮부터 사용할 수 없도록 변경하고 인벤토리 사용 불가 표시 추가",
  "임시 안전 지대 페이즈에서 사망 후 부활한 팀원에게 차단벽 이탈 판정이 적용되지 않던 문제 수정",
  "검색창 겹받침 초성 검색 지원 및 코발트 프로토콜 연속 3킬 미션 제거",
] as const;

export async function Patch133Overview({
  copy,
  locale,
}: {
  copy: ForecastCopy;
  locale: RouteLocale;
}) {
  const data = getForecastAnalysis(locale, copy);
  const t = await getStaticTranslator("header", patchDataLanguage(locale));

  return (
    <div className="min-w-0 space-y-6">
      <section className="dashboard-panel min-w-0 px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
              <span className="dashboard-kicker">PATCH 13.3</span>
              <time dateTime="2026-12-10">2026-12-10</time>
              <a
                href={PATCH_13_3_SOURCE}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 hover:text-[var(--color-foreground)]"
              >
                {copy.source} ↗
              </a>
            </div>
            <p className="text-sm leading-6 text-[var(--color-muted-foreground)]">
              {t("seasonDataCollectionNoticeDetail")}
            </p>
          </div>
          <Link
            href={localizeRoutePath("/patch-analysis/13.3", locale)}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
          >
            {t("seasonDataCollectionNoticeItem2Badge")}
            <ArrowRight size={14} aria-hidden />
          </Link>
        </div>

        {locale === "ko" ? (
          <nav
            aria-label="13.3 패치 섹션"
            className="mt-4 flex flex-wrap gap-4 border-t border-[var(--color-border)] pt-3 text-sm text-[var(--color-muted-foreground)]"
          >
            <a href="#patch-systems" className="underline-offset-4 hover:underline">
              장비·특성·스킬
            </a>
            <a href="#patch-quality" className="underline-offset-4 hover:underline">
              게임·시스템 변경
            </a>
            <a href="#patch-rank" className="underline-offset-4 hover:underline">
              유니온·사전 안내
            </a>
          </nav>
        ) : null}
      </section>

      <IndirectSystemsSection
        id="patch-systems"
        copy={copy}
        groups={data.indirectGroups}
        totalCount={data.indirectNames.length}
      />
    </div>
  );
}

export function Patch133Extras() {
  return (
    <>
      <section id="patch-quality" className={section}>
        <div>
          <p className="dashboard-kicker">PLAY &amp; QUALITY OF LIFE</p>
          <h2 className={`mt-2 ${heading}`}>게임·시스템 변경</h2>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 md:grid-cols-[repeat(2,minmax(0,1fr))]">
          {SYSTEM_HIGHLIGHTS.map((item) => (
            <article key={item.title} className="border-b border-[var(--color-border)] py-5">
              <h3 className="font-semibold">{item.title}</h3>
              <p className={`mt-2 ${muted}`}>{item.text}</p>
            </article>
          ))}
        </div>
        <details className="rounded-xl bg-[var(--color-surface-2)] p-5">
          <summary className="cursor-pointer font-semibold focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
            주요 버그 수정 및 개선 사항
          </summary>
          <ul className="mt-4 space-y-3 text-sm leading-6">
            {FIXES_13_3.map((fix) => (
              <li key={fix}>{fix}</li>
            ))}
          </ul>
          <a
            href={PATCH_13_3_SOURCE}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4"
          >
            전체 수정 보기 ↗
          </a>
        </details>
      </section>

      <section id="patch-rank" className={section}>
        <h2 className={heading}>유니온·사전 안내</h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[repeat(2,minmax(0,1fr))]">
          <article className="rounded-xl border border-[var(--color-border)] p-5">
            <p className="dashboard-kicker">12월 10일 ~ 12월 22일</p>
            <h3 className="mt-2 font-bold">시즌 13 루미아 유니온 대전(Beta)</h3>
            <p className={`mt-3 ${muted}`}>
              최대 4인이 하나의 유니온을 구성하며 골드 티어 이상부터 팀을 생성할 수 있습니다. 승급
              2회 이상 기록 시 참여 보상이 지급됩니다.
            </p>
          </article>
          <article className="rounded-xl border border-[var(--color-border)] p-5">
            <p className="dashboard-kicker">13.4 예고</p>
            <h3 className="mt-2 font-bold">확률형 아이템 변경 사전 안내</h3>
            <p className={`mt-3 ${muted}`}>
              13.4 업데이트부터 박스·분해·개인 상점의 구성품 및 확률이 변경됩니다. 세부 확률은{" "}
              <a
                href={PATCH_13_3_SOURCE}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4"
              >
                공식 원문
              </a>
              에서 확인할 수 있습니다.
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
