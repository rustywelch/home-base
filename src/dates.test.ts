import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  daysBetween,
  formatIsoDate,
  isBefore,
  isOnOrBefore,
  parseIsoDate,
  todayIso,
} from "./dates";

describe("ISO date parsing", () => {
  it("round-trips a valid date", () => {
    expect(formatIsoDate(parseIsoDate("2026-12-09"))).toBe("2026-12-09");
  });

  it("rejects a malformed string", () => {
    expect(() => parseIsoDate("12/09/2026")).toThrow();
  });

  it("rejects an impossible calendar date", () => {
    expect(() => parseIsoDate("2026-02-30")).toThrow();
  });

  it("accepts Feb 29 in a leap year", () => {
    expect(() => parseIsoDate("2024-02-29")).not.toThrow();
  });

  it("rejects Feb 29 in a non-leap year", () => {
    expect(() => parseIsoDate("2026-02-29")).toThrow();
  });
});

describe("addDays", () => {
  it("adds positive days", () => {
    expect(addDays("2026-12-09", 5)).toBe("2026-12-14");
  });

  it("subtracts with negative days", () => {
    expect(addDays("2026-12-09", -5)).toBe("2026-12-04");
  });

  it("crosses a month boundary", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
  });

  it("crosses a year boundary", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("addMonths", () => {
  it("adds whole months", () => {
    expect(addMonths("2026-01-15", 2)).toBe("2026-03-15");
  });

  it("clamps to the end of a short month", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  });

  it("clamps to Feb 29 in a leap year", () => {
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
  });

  it("crosses a year boundary", () => {
    expect(addMonths("2026-11-15", 3)).toBe("2027-02-15");
  });

  it("handles a full year", () => {
    expect(addMonths("2026-06-01", 12)).toBe("2027-06-01");
  });
});

describe("daysBetween", () => {
  it("counts forward", () => {
    expect(daysBetween("2026-12-09", "2026-12-19")).toBe(10);
  });

  it("counts backward as negative", () => {
    expect(daysBetween("2026-12-19", "2026-12-09")).toBe(-10);
  });

  it("returns zero for the same day", () => {
    expect(daysBetween("2026-12-09", "2026-12-09")).toBe(0);
  });
});

describe("comparisons", () => {
  it("isBefore is strict", () => {
    expect(isBefore("2026-12-09", "2026-12-10")).toBe(true);
    expect(isBefore("2026-12-09", "2026-12-09")).toBe(false);
  });

  it("isOnOrBefore includes equality", () => {
    expect(isOnOrBefore("2026-12-09", "2026-12-09")).toBe(true);
    expect(isOnOrBefore("2026-12-10", "2026-12-09")).toBe(false);
  });
});

describe("todayIso", () => {
  it("formats the local calendar day", () => {
    const d = new Date(2026, 11, 9, 23, 30); // local Dec 9
    expect(todayIso(d)).toBe("2026-12-09");
  });
});