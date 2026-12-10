import { describe, expect, it } from "vitest";
import {
  computeNextDue,
  effectiveDueDate,
  maintenanceStatus,
} from "./maintenance";
import type { MaintenanceTask, Recurrence } from "./types";

function task(overrides: Partial<MaintenanceTask> = {}): MaintenanceTask {
  return {
    id: "tsk_test",
    name: "Test task",
    recurrence: { kind: "interval", days: 90 },
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("computeNextDue", () => {
  it("adds days for an interval", () => {
    expect(computeNextDue({ kind: "interval", days: 90 }, "2026-01-01")).toBe("2026-04-01");
  });

  it("adds months for monthly", () => {
    expect(computeNextDue({ kind: "monthly", months: 3 }, "2026-01-15")).toBe("2026-04-15");
  });

  it("adds a year for yearly", () => {
    expect(computeNextDue({ kind: "yearly", months: 12 }, "2026-03-01")).toBe("2027-03-01");
  });

  it("returns undefined for once", () => {
    expect(computeNextDue({ kind: "once" }, "2026-03-01")).toBeUndefined();
  });
});

describe("effectiveDueDate", () => {
  it("prefers an explicit nextDueOn", () => {
    const t = task({ lastDoneOn: "2026-01-01", nextDueOn: "2026-05-05" });
    expect(effectiveDueDate(t)).toBe("2026-05-05");
  });

  it("computes from lastDoneOn when no explicit date", () => {
    const t = task({ lastDoneOn: "2026-01-01" });
    expect(effectiveDueDate(t)).toBe("2026-04-01");
  });

  it("is undefined when never done and no explicit date", () => {
    expect(effectiveDueDate(task())).toBeUndefined();
  });
});

describe("maintenanceStatus", () => {
  it("is overdue when past the due date", () => {
    const t = task({ lastDoneOn: "2026-01-01" }); // due 2026-04-01
    const info = maintenanceStatus(t, "2026-06-01");
    expect(info.status).toBe("overdue");
    expect(info.daysUntilDue).toBeLessThan(0);
  });

  it("is due-soon inside the window", () => {
    const t = task({ lastDoneOn: "2026-01-01" }); // due 2026-04-01
    const info = maintenanceStatus(t, "2026-03-25", 14);
    expect(info.status).toBe("due-soon");
    expect(info.daysUntilDue).toBe(7);
  });

  it("is due-soon on the exact due day", () => {
    const t = task({ lastDoneOn: "2026-01-01" });
    const info = maintenanceStatus(t, "2026-04-01", 14);
    expect(info.status).toBe("due-soon");
    expect(info.daysUntilDue).toBe(0);
  });

  it("is upcoming when far away", () => {
    const t = task({ lastDoneOn: "2026-01-01" });
    const info = maintenanceStatus(t, "2026-02-01", 14);
    expect(info.status).toBe("upcoming");
  });

  it("treats a never-done recurring task as due now", () => {
    const info = maintenanceStatus(task(), "2026-06-01");
    expect(info.status).toBe("due-soon");
    expect(info.reason).toContain("Never completed");
  });

  it("marks a never-dated one-off as unscheduled", () => {
    const t = task({ recurrence: { kind: "once" } });
    const info = maintenanceStatus(t, "2026-06-01");
    expect(info.status).toBe("unscheduled");
  });

  it("honors an explicit nextDueOn", () => {
    const t = task({ nextDueOn: "2026-05-05" });
    const info = maintenanceStatus(t, "2026-06-01");
    expect(info.status).toBe("overdue");
  });
});