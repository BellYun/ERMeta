import { NextIntlClientProvider } from "next-intl";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ko from "@/../messages/ko.json";
import { PatchComparisonTab } from "@/components/features/character-analysis/PatchComparisonTab";
import { PatchLogTab } from "@/components/features/character-analysis/PatchLogTab";

vi.mock("@/data/patch-notes", () => {
  const patches = ["12.8", "12.7", "12.1", "11.10", "11.7", "11.6", "11.1", "11.0", "10.7"];
  return {
    getAllPatchVersions: () => patches,
    getCharacterPatchHistory: (code: number) =>
      (code === 99 ? [] : code === 11 ? ["10.7"] : patches).map((patch) => ({
        characterCode: code,
        patch,
        changes: [
          {
            target: `change-${patch}`,
            changeType: "buff",
            description: ["피해량 증가"],
            valueSummary: "10 → 20",
          },
        ],
      })),
  };
});

function render(currentPatch: string | null, selectedCode = 10) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
      <PatchLogTab currentPatch={currentPatch} selectedCode={selectedCode} />
    </NextIntlClientProvider>
  );
}

describe("character patch history", () => {
  it("renders all older cards newest first and excludes future notes", () => {
    const html = render("12.7");
    const patches = ["12.7", "12.1", "11.10", "11.7", "11.6", "11.1", "11.0", "10.7"];
    patches.forEach((patch, index) => {
      expect(html).toContain(`>change-${patch}</span>`);
      if (index > 0)
        expect(html.indexOf(`>change-${patch}</span>`)).toBeGreaterThan(
          html.indexOf(`>change-${patches[index - 1]}</span>`)
        );
    });
    expect(html).not.toContain(">change-12.8</span>");
    expect(html.match(/data-patch-history-card/g)).toHaveLength(8);
    // Height-based disclosure owns the sole expand button.
    expect(html).not.toContain("aria-expanded");
  });

  it("includes older seasons for an earlier selected patch", () => {
    const html = render("12.1");
    expect(html).toContain("change-11.1");
    expect(html).toContain("change-11.0");
    expect(html).toContain("change-10.7");
    expect(html).not.toContain("change-12.7");
  });

  it("keeps history accessible when the character only has older changes", () => {
    const html = render("12.7", 11);
    expect(html).toContain("change-10.7");
    expect(html).not.toContain(ko.characterPatch.noRecentChanges);
  });

  it("falls back to the latest patch when none is selected", () => {
    const html = render(null);
    expect(html).toContain("change-12.8");
    expect(html).toContain("change-10.7");
  });

  it("shows the empty history state without cards", () => {
    const html = render("12.7", 99);
    expect(html).toContain("수집된 패치노트에 이 실험체의 변경 기록이 없습니다.");
    expect(html).not.toContain("data-patch-history-card");
    expect(html).not.toContain("aria-expanded");
  });
});

describe("patch comparison points", () => {
  it("keeps all eight patches visible when their statistics are unavailable", () => {
    const patches = ["12.7", "12.6", "12.5", "12.4", "12.3", "12.2", "12.1", "11.7"];
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="ko" messages={ko} timeZone="Asia/Seoul">
        <PatchComparisonTab
          patchVersions={patches}
          chartData={[]}
          stats={null}
          loading={false}
          selectedCode={10}
        />
      </NextIntlClientProvider>
    );
    const body = html.slice(html.indexOf("<tbody>"), html.indexOf("</tbody>"));
    expect(body.match(/<tr\b/g)).toHaveLength(8);
    patches.forEach((patch, index) => {
      expect(body).toContain(patch);
      if (index > 0) expect(body.indexOf(patch)).toBeGreaterThan(body.indexOf(patches[index - 1]));
    });
    expect(body.match(/—/g)).toHaveLength(16);
    expect(body).not.toContain("0.00%");
    expect(body.match(new RegExp(ko.characterPatch.current, "g"))).toHaveLength(1);
  });
});
