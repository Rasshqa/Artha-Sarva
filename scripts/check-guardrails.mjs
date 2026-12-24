import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");
const MAX_LINES = 800;

// Existing files pinned to their current line count so they can only shrink.
const MODULE_SIZE_RATCHET = {
  "src/services/agent.ts": 2478,
  "src/services/ledger.ts": 1934,
  "src/app/gerbang-persetujuan/page.tsx": 942,
  "src/components/app-shell.tsx": 891,
  "src/components/chat/agent-chat-drawer.tsx": 848,
  "src/services/anomalies.ts": 844,
  "src/components/arva/arva-avatar.tsx": 831,
  "src/components/agent-panel.tsx": 817,
  "src/app/rekonsiliasi-anomali/page.tsx": 802,
};

// Explicit UTC-derived dates (not SQL DATE local-midnight values).
const ISO_SLICE_ALLOWLIST = new Set([
  "src/lib/bank-parser.ts",
  "src/lib/export.ts",
]);

// Audited JSON.parse call sites wrapped in try/catch returning HTTP 400.
const API_JSON_PARSE_ALLOWLIST = new Set([
  "src/app/api/entities/[id]/conversations/[conversationId]/messages/route.ts",
]);

function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

const errors = [];

for (const file of walk(SRC_DIR)) {
  const rel = path.relative(ROOT, file).split(path.sep).join("/");
  const content = fs.readFileSync(file, "utf8");
  const lines = content.split(/\r?\n/);
  const lineCount = content.endsWith("\n") ? lines.length - 1 : lines.length;

  // 1. WIB/UTC date-shift guardrail
  if (!ISO_SLICE_ALLOWLIST.has(rel)) {
    lines.forEach((line, idx) => {
      if (line.includes(".toISOString().slice(0, 10)")) {
        errors.push(
          `${rel}:${idx + 1}: avoid .toISOString().slice(0, 10) — use toIsoDate() from src/lib/format.ts to prevent UTC/WIB day-shift bugs.`,
        );
      }
    });
  }

  // 2. Unguarded JSON.parse guardrail in API routes
  if (rel.startsWith("src/app/api/") && !API_JSON_PARSE_ALLOWLIST.has(rel)) {
    lines.forEach((line, idx) => {
      if (line.includes("JSON.parse(")) {
        errors.push(
          `${rel}:${idx + 1}: avoid bare JSON.parse() in API routes — wrap in try/catch returning LedgerError(..., 400) or use a shared Zod parser.`,
        );
      }
    });
  }

  // 3. Module-size ratchet
  const limit = MODULE_SIZE_RATCHET[rel] ?? MAX_LINES;
  if (lineCount > limit) {
    const kind = rel in MODULE_SIZE_RATCHET ? `ratchet ${limit}` : `max ${MAX_LINES}`;
    errors.push(
      `${rel}: ${lineCount} lines exceeds module-size limit (${kind}). Decompose before growing further.`,
    );
  }
}

if (errors.length > 0) {
  console.error("Guardrail check failed:\n");
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log("Guardrails OK (dates, API JSON.parse, module-size ratchet).");
