import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

// tsconfig.json uses `"jsx": "preserve"` for Next.js; provide React for Vitest's classic transform.
(globalThis as { React?: typeof React }).React = React;
import { ArvaAvatar } from "@/components/arva/arva-avatar";
import {
  ARVA_STATES,
  ARVA_STATE_META,
  resolveBaselineArvaState,
  type ArvaState,
} from "@/components/arva/types";
import { ArthaSarvaLogo } from "@/components/ui/artha-sarva-logo";

const EXPECTED_STATES: ArvaState[] = [
  "greeting",
  "processing",
  "report_processing",
  "analyzing",
  "understanding",
  "presenting",
  "report_success",
  "success",
  "thanks",
  "alert",
  "validating",
  "sleeping",
];

describe("ArthaSarvaLogo geometric blue A ribbon", () => {
  it("renders a crisp geometric blue ribbon SVG without raster assets", () => {
    const html = renderToStaticMarkup(React.createElement(ArthaSarvaLogo));
    expect(html).toContain('data-testid="artha-sarva-logo"');
    expect(html).toContain("<svg");
    expect(html).toContain("Artha Sarva");
    expect(html).toContain("#1A73E8");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<video");
  });

  it("supports compact icon-only mode for mobile headers", () => {
    const html = renderToStaticMarkup(
      React.createElement(ArthaSarvaLogo, { showWordmark: false, compact: true }),
    );
    expect(html).toContain('data-testid="artha-sarva-logo"');
    expect(html).not.toContain(">Artha Sarva<");
  });
});

describe("Arva interactive 2D avatar engine", () => {
  it("defines all 12 canonical ArvaState values with Indonesian labels", () => {
    expect([...ARVA_STATES].sort()).toEqual([...EXPECTED_STATES].sort());
    for (const state of EXPECTED_STATES) {
      expect(ARVA_STATE_META[state].label.length).toBeGreaterThan(0);
    }
    expect(ARVA_STATE_META.sleeping.label).toBe("Istirahat Dulu");
    expect(ARVA_STATE_META.thanks.label).toBe("Terima Kasih!");
  });

  it("renders every canonical state purely in code with inspectable data-arva-state and $ emblem", () => {
    for (const state of EXPECTED_STATES) {
      const html = renderToStaticMarkup(
        React.createElement(ArvaAvatar, { state, interactive: false }),
      );
      expect(html).toContain(`data-arva-state="${state}"`);
      expect(html).toContain('data-arva-symbol="$"');
      expect(html).toContain("<svg");
      expect(html).not.toContain("<img");
      expect(html).not.toContain("<video");
      expect(html).toContain("$");
    }
  });

  it("renders the gold medallion/coin symbol as $ and never A in greeting and thanks poses", () => {
    const greetingHtml = renderToStaticMarkup(
      React.createElement(ArvaAvatar, { state: "greeting", interactive: false }),
    );
    const thanksHtml = renderToStaticMarkup(
      React.createElement(ArvaAvatar, { state: "thanks", interactive: false }),
    );

    expect(greetingHtml).toMatch(/data-testid="arva-medallion-symbol"[^>]*>\$<\/text>/);
    expect(thanksHtml).toMatch(/data-testid="arva-coin-symbol"[^>]*>\$<\/text>/);
    expect(greetingHtml).not.toMatch(/data-testid="arva-medallion-symbol"[^>]*>A<\/text>/);
    expect(thanksHtml).not.toMatch(/data-testid="arva-coin-symbol"[^>]*>A<\/text>/);
  });

  it("renders distinct state-specific visual cues across all key poses", () => {
    const htmlFor = (state: ArvaState) =>
      renderToStaticMarkup(
        React.createElement(ArvaAvatar, { state, interactive: false }),
      );

    expect(htmlFor("processing")).toContain('data-testid="arva-prop-laptop"');
    expect(htmlFor("report_processing")).toContain('data-testid="arva-prop-laptop"');
    expect(htmlFor("report_success")).toContain('data-testid="arva-prop-report"');
    expect(htmlFor("presenting")).toContain('data-testid="arva-prop-tablet"');
    expect(htmlFor("thanks")).toContain('data-testid="arva-prop-coin"');
    expect(htmlFor("alert")).toContain('data-testid="arva-prop-alert-ledge"');
    expect(htmlFor("analyzing")).toContain('data-testid="arva-effect-question"');
    expect(htmlFor("sleeping")).toContain('data-testid="arva-effect-zzz"');
  });

  it("derives baseline workspace state according to priority rules", () => {
    expect(
      resolveBaselineArvaState({
        pendingApprovalCount: 2,
        openAnomalyCount: 3,
      }),
    ).toBe("validating");

    expect(
      resolveBaselineArvaState({
        pendingApprovalCount: 0,
        openAnomalyCount: 1,
      }),
    ).toBe("alert");

    expect(
      resolveBaselineArvaState({
        pendingApprovalCount: 0,
        openAnomalyCount: 0,
      }),
    ).toBe("greeting");

    expect(
      resolveBaselineArvaState({
        pendingApprovalCount: 0,
        openAnomalyCount: 0,
        ambientOverride: "report_success",
      }),
    ).toBe("report_success");
  });
});
