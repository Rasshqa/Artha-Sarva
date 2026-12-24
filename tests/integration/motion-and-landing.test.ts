import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

// tsconfig.json uses `"jsx": "preserve"` for Next.js; provide React for Vitest's classic transform.
(globalThis as { React?: typeof React }).React = React;

import { AgentPipelineVisualizer } from "@/components/motion/agent-pipeline-visualizer";
import { AnimatedCounter, AnimatedRupiah } from "@/components/motion/animated-number";
import { PostingCelebration } from "@/components/motion/posting-celebration";
import { ShimmerSkeleton } from "@/components/motion/stagger";
import LandingPage from "@/app/page";

describe("Shared motion primitives (#20)", () => {
  it("renders AnimatedRupiah and AnimatedCounter with exact formatted initial values for SSR and tests", () => {
    const rupiahHtml = renderToStaticMarkup(
      React.createElement(AnimatedRupiah, {
        value: 18450000,
        testId: "dashboard-cash-balance",
      }),
    );
    expect(rupiahHtml).toContain('data-testid="dashboard-cash-balance"');
    expect(rupiahHtml).toContain("18.450.000");

    const countHtml = renderToStaticMarkup(
      React.createElement(AnimatedCounter, {
        value: 3,
        testId: "dashboard-pending-approvals",
      }),
    );
    expect(countHtml).toContain('data-testid="dashboard-pending-approvals"');
    expect(countHtml).toContain(">3<");
  });

  it("renders AgentPipelineVisualizer with amber HITL shield pause state when approvals are pending", () => {
    const pausedHtml = renderToStaticMarkup(
      React.createElement(AgentPipelineVisualizer, {
        status: "AWAITING_APPROVAL",
        completedStepCount: 6,
        pendingApprovalCount: 2,
        hasHitlStep: true,
        isRunning: false,
      }),
    );
    expect(pausedHtml).toContain('data-testid="agent-pipeline-visualizer"');
    expect(pausedHtml).toContain('data-testid="agent-pipeline-hitl-pulse"');
    expect(pausedHtml).toContain("Gerbang Persetujuan");
    expect(pausedHtml).toContain("2");

    const idleDoneHtml = renderToStaticMarkup(
      React.createElement(AgentPipelineVisualizer, {
        status: "COMPLETED",
        completedStepCount: 4,
        pendingApprovalCount: 0,
        hasHitlStep: false,
        isRunning: false,
      }),
    );
    expect(idleDoneHtml).not.toContain('data-testid="agent-pipeline-hitl-pulse"');
    expect(idleDoneHtml).toContain("Selesai");
  });

  it("renders PostingCelebration stamp with TERPOSTING label when visible", () => {
    const html = renderToStaticMarkup(
      React.createElement(PostingCelebration, {
        visible: true,
        label: "TERPOSTING",
        subtitle: "Dicatat permanen ke Buku Besar & Jejak Audit",
      }),
    );
    expect(html).toContain('data-testid="posting-celebration-stamp"');
    expect(html).toContain("TERPOSTING");
    expect(html).toContain("Buku Besar");

    const hiddenHtml = renderToStaticMarkup(
      React.createElement(PostingCelebration, {
        visible: false,
      }),
    );
    expect(hiddenHtml).toBe("");
  });

  it("renders light-mode ShimmerSkeleton with accessible aria-hidden decorative styling", () => {
    const html = renderToStaticMarkup(
      React.createElement(ShimmerSkeleton, { className: "h-6 w-32" }),
    );
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("artha-shimmer");
  });
});

describe("Animated Landing Page (/) (#20)", () => {
  it("renders interactive Arva hero ($ emblem), 4-stage pipeline, dual CTAs, and synthetic-data disclaimer", () => {
    const html = renderToStaticMarkup(React.createElement(LandingPage));

    expect(html).toContain('data-testid="artha-sarva-logo"');
    expect(html).toContain('data-arva-symbol="$"');
    expect(html).toContain('data-testid="landing-sandbox-cta"');
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain('data-testid="landing-login-cta"');
    expect(html).toContain('href="/masuk"');
    expect(html).toContain('data-testid="landing-register-cta"');
    expect(html).toContain('href="/daftar"');
    expect(html).toContain('data-testid="landing-pipeline-showcase"');
    expect(html).toContain("Dokumen Sumber");
    expect(html).toContain("13");
    expect(html).toContain("Gerbang Persetujuan");
    expect(html).toContain("Laporan Keuangan");
    expect(html).toContain("Ringkasan Pajak");
    expect(html).toContain("Agentic Era");
    expect(html).toContain("100% sintetis/fiktif");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<video");
    expect(html).not.toContain("—");
  });
});
