import { describe, expect, it } from "vitest";
import { buildDigest } from "./digest";
import { renderMarkdownReport } from "./report";
import { emptyDocument, type Asset, type HomeDocument, type MaintenanceTask } from "./types";

function asset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: "ast_1",
    name: "Furnace",
    category: "appliance",
    location: "garage",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function task(overrides: Partial<MaintenanceTask> = {}): MaintenanceTask {
  return {
    id: "tsk_1",
    name: "Replace filter",
    recurrence: { kind: "interval", days: 90 },
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function doc(partial: Partial<HomeDocument> = {}): HomeDocument {
  return { ...emptyDocument("2026-01-01T00:00:00Z"), ...partial };
}

describe("renderMarkdownReport", () => {
  it("has a title with the date", () => {
    const digest = buildDigest(doc(), { today: "2026-06-01" });
    const md = renderMarkdownReport(digest);
    expect(md).toContain("# Home base report — 2026-06-01");
  });

  it("says the house is happy when nothing needs attention", () => {
    const digest = buildDigest(doc(), { today: "2026-06-01" });
    const md = renderMarkdownReport(digest);
    expect(md).toContain("Nothing needs attention");
  });

  it("lists overdue tasks as checkboxes", () => {
    const d = doc({ tasks: [task({ lastDoneOn: "2026-01-01" })] });
    const digest = buildDigest(d, { today: "2026-06-01" });
    const md = renderMarkdownReport(digest);
    expect(md).toContain("## Overdue maintenance");
    expect(md).toMatch(/- \[ \] Replace filter/);
  });

  it("includes the asset location", () => {
    const d = doc({
      assets: [asset({ purchasedOn: "2025-01-01", warrantyMonths: 12 })],
    });
    const digest = buildDigest(d, { today: "2025-12-20", warrantySoonDays: 30 });
    const md = renderMarkdownReport(digest);
    expect(md).toContain("Furnace (garage)");
  });

  it("summarizes counts in the header", () => {
    const d = doc({ assets: [asset()], tasks: [task()] });
    const digest = buildDigest(d, { today: "2026-06-01" });
    const md = renderMarkdownReport(digest);
    expect(md).toContain("1 assets, 1 maintenance tasks");
  });
});