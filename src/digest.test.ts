import { describe, expect, it } from "vitest";
import { buildDigest } from "./digest";
import { emptyDocument, type Asset, type HomeDocument, type MaintenanceTask } from "./types";

function asset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: "ast_1",
    name: "Furnace",
    category: "appliance",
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

describe("buildDigest", () => {
  it("reports an empty house as happy", () => {
    const digest = buildDigest(doc(), { today: "2026-06-01" });
    expect(digest.counts.needsAttention).toBe(0);
    expect(digest.overdueTasks).toHaveLength(0);
    expect(digest.expiringWarranties).toHaveLength(0);
  });

  it("surfaces an expiring warranty", () => {
    const d = doc({
      assets: [asset({ purchasedOn: "2025-01-01", warrantyMonths: 12 })],
    });
    const digest = buildDigest(d, { today: "2025-12-20", warrantySoonDays: 30 });
    expect(digest.expiringWarranties).toHaveLength(1);
    expect(digest.expiringWarranties[0]!.asset.name).toBe("Furnace");
    expect(digest.counts.needsAttention).toBe(1);
  });

  it("surfaces an expired warranty separately", () => {
    const d = doc({
      assets: [asset({ purchasedOn: "2024-01-01", warrantyMonths: 12 })],
    });
    const digest = buildDigest(d, { today: "2026-06-01" });
    expect(digest.expiredWarranties).toHaveLength(1);
    expect(digest.expiringWarranties).toHaveLength(0);
  });

  it("flags assets with missing warranty info", () => {
    const d = doc({ assets: [asset()] });
    const digest = buildDigest(d, { today: "2026-06-01" });
    expect(digest.unknownWarranties).toHaveLength(1);
  });

  it("surfaces overdue maintenance", () => {
    const d = doc({ tasks: [task({ lastDoneOn: "2026-01-01" })] }); // due 2026-04-01
    const digest = buildDigest(d, { today: "2026-06-01" });
    expect(digest.overdueTasks).toHaveLength(1);
    expect(digest.counts.needsAttention).toBe(1);
  });

  it("links a task to its asset", () => {
    const a = asset({ id: "ast_furnace" });
    const d = doc({
      assets: [a],
      tasks: [task({ assetId: "ast_furnace", lastDoneOn: "2026-01-01" })],
    });
    const digest = buildDigest(d, { today: "2026-06-01" });
    expect(digest.overdueTasks[0]!.asset?.name).toBe("Furnace");
  });

  it("counts assets and tasks", () => {
    const d = doc({
      assets: [asset({ id: "a" }), asset({ id: "b", name: "Vac" })],
      tasks: [task({ id: "t" })],
    });
    const digest = buildDigest(d, { today: "2026-06-01" });
    expect(digest.counts.assets).toBe(2);
    expect(digest.counts.tasks).toBe(1);
  });

  it("respects custom soon windows", () => {
    const d = doc({
      assets: [asset({ purchasedOn: "2025-01-01", warrantyMonths: 12 })],
    });
    // 2025-12-01 is 31 days before 2026-01-01.
    expect(buildDigest(d, { today: "2025-12-01", warrantySoonDays: 60 }).expiringWarranties).toHaveLength(1);
    expect(buildDigest(d, { today: "2025-12-01", warrantySoonDays: 5 }).expiringWarranties).toHaveLength(0);
  });
});