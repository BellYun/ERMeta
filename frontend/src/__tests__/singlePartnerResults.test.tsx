import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import ko from "@/../messages/ko.json";
import { SinglePartnerResults } from "@/components/features/synergy/SinglePartnerResults";

vi.mock("next/navigation", () => ({
  usePathname: () => "/synergy",
  useSearchParams: () => new URLSearchParams({ ally1: "1", sort: "totalGames" }),
}));

vi.mock("@/components/L10nProvider", () => ({
  useL10n: () => ({ l10n: new Map() }),
}));

vi.mock("@/components/features/synergy/SinglePartnerCard", () => ({
  SinglePartnerCard: () => null,
}));

it("renders legacy partner results controls without a focus pool drawer", () => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
      <SinglePartnerResults
        ally={{ charCode: 1, weaponCode: null }}
        focus={[{ charCode: 2, weaponCode: 0 }]}
        onReset={() => {}}
      />
    </NextIntlClientProvider>
  );

  expect(html).toContain("재키 기준 내 픽 추천");
  expect(html).toContain('role="group" aria-label="정렬"');
  expect(html).toContain('aria-pressed="true" data-active="true"');
  expect(html).toContain("내 풀 1명 우선 표시");
  expect(html).not.toContain('aria-haspopup="dialog"');
  expect(html).toContain(ko.singlePartnerResults.scope);
});
