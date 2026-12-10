import { describe, expect, it } from "vitest";
import { warrantyStatus } from "./warranty";
import type { Asset } from "./types";

function asset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: "ast_test",
    name: "Test",
    category: "appliance",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("warrantyStatus", () => {
  it("is unknown without a purchase date", () => {
    const info = warrantyStatus(asset({ warrantyMonths: 12 }), "2026-06-01");
    expect(info.status).toBe("unknown");
    expect(info.reason).toContain("purchase date");
  });

  it("is unknown without a warranty length", () => {
    const info = warrantyStatus(asset({ purchasedOn: "2026-01-01" }), "2026-06-01");
    expect(info.status).toBe("unknown");
    expect(info.reason).toContain("warranty length");
  });

  it("is active when far from expiry", () => {
    const info = warrantyStatus(
      asset({ purchasedOn: "2026-01-01", warrantyMonths: 24 }),
      "2026-06-01",
    );
    expect(info.status).toBe("active");
    expect(info.endsOn).toBe("2028-01-01");
    expect(info.daysRemaining).toBeGreaterThan(30);
  });

  it("is expiring-soon inside the window", () => {
    const info = warrantyStatus(
      asset({ purchasedOn: "2025-01-01", warrantyMonths: 12 }),
      "2025-12-20",
      30,
    );
    expect(info.status).toBe("expiring-soon");
    expect(info.endsOn).toBe("2026-01-01");
    expect(info.daysRemaining).toBe(12);
  });

  it("is expiring-soon on the exact end day", () => {
    const info = warrantyStatus(
      asset({ purchasedOn: "2025-01-01", warrantyMonths: 12 }),
      "2026-01-01",
      30,
    );
    expect(info.status).toBe("expiring-soon");
    expect(info.daysRemaining).toBe(0);
  });

  it("is expired after the end date", () => {
    const info = warrantyStatus(
      asset({ purchasedOn: "2024-01-01", warrantyMonths: 12 }),
      "2026-06-01",
    );
    expect(info.status).toBe("expired");
    expect(info.endsOn).toBe("2025-01-01");
    expect(info.daysRemaining).toBeLessThan(0);
  });

  it("respects a custom soon window", () => {
    const a = asset({ purchasedOn: "2025-01-01", warrantyMonths: 12 });
    expect(warrantyStatus(a, "2025-12-01", 60).status).toBe("expiring-soon");
    expect(warrantyStatus(a, "2025-12-01", 5).status).toBe("active");
  });
});