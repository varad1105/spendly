import { describe, expect, it } from "vitest";

import {
  CRITICAL_THRESHOLD,
  WARNING_THRESHOLD,
  calcPercent,
  evaluateAlerts,
  getRequiredAlertLevels,
  getStatus,
  groupBy,
  reconcileAlerts,
} from "./budgetLogic";

describe("budget thresholds", () => {
  it("uses the same thresholds as the server", () => {
    expect(WARNING_THRESHOLD).toBe(80);
    expect(CRITICAL_THRESHOLD).toBe(100);
  });

  it("returns green/yellow/red at the expected boundaries", () => {
    expect(getStatus(79.99)).toBe("green");
    expect(getStatus(80)).toBe("yellow");
    expect(getStatus(99.99)).toBe("yellow");
    expect(getStatus(100)).toBe("red");
    expect(getStatus(120)).toBe("red");
  });
});

describe("calcPercent", () => {
  it("rounds to 2 decimals", () => {
    expect(calcPercent(1, 3)).toBe(33.33);
    expect(calcPercent(850, 1000)).toBe(85);
  });

  it("returns 0 when the limit is 0 or negative", () => {
    expect(calcPercent(500, 0)).toBe(0);
    expect(calcPercent(500, -10)).toBe(0);
  });

  it("handles empty or invalid input", () => {
    expect(calcPercent("", 1000)).toBe(0);
    expect(calcPercent("abc", 1000)).toBe(0);
    expect(calcPercent(500, "")).toBe(0);
  });
});

describe("evaluateAlerts", () => {
  it("70% creates no alerts", () => {
    expect(evaluateAlerts([], 700, 1000)).toEqual([]);
  });

  it("85% creates a warning alert", () => {
    const alerts = evaluateAlerts([], 850, 1000);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].level).toBe("warning");
    expect(alerts[0].message).toBe("Warning: 85% of budget used");
  });

  it("105% after a warning creates a critical alert", () => {
    const warning = evaluateAlerts([], 850, 1000);
    const alerts = evaluateAlerts(warning, 1050, 1000);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].level).toBe("critical");
    expect(alerts[0].message).toBe("Critical: 105% of budget used");
  });

  it("110% after critical creates no alerts", () => {
    const previous = [
      { level: "warning" },
      { level: "critical" },
    ];
    expect(evaluateAlerts(previous, 1100, 1000)).toEqual([]);
  });

  it("a jump from 50% to 120% in one entry creates warning and critical", () => {
    const alerts = evaluateAlerts([], 1200, 1000);
    expect(alerts.map((alert) => alert.level)).toEqual(["warning", "critical"]);
    expect(alerts[0].message).toBe("Warning: 120% of budget used");
    expect(alerts[1].message).toBe("Critical: 120% of budget used");
  });

  it("creates no alerts when the limit is 0", () => {
    expect(evaluateAlerts([], 500, 0)).toEqual([]);
    expect(evaluateAlerts([], 0, 0)).toEqual([]);
  });

  it("never duplicates an existing level", () => {
    const previous = [{ level: "warning" }];
    expect(evaluateAlerts(previous, 900, 1000)).toEqual([]);
    expect(evaluateAlerts(previous, 1200, 1000).map((a) => a.level)).toEqual([
      "critical",
    ]);
    expect(evaluateAlerts(["warning", "critical"], 1200, 1000)).toEqual([]);
  });
});

describe("getRequiredAlertLevels", () => {
  it("returns the levels required at each threshold", () => {
    expect(getRequiredAlertLevels(79.99)).toEqual([]);
    expect(getRequiredAlertLevels(80)).toEqual(["warning"]);
    expect(getRequiredAlertLevels(99.99)).toEqual(["warning"]);
    expect(getRequiredAlertLevels(100)).toEqual(["warning", "critical"]);
    expect(getRequiredAlertLevels(250)).toEqual(["warning", "critical"]);
  });
});

describe("reconcileAlerts", () => {
  it("adds both warning and critical when jumping straight past 100%", () => {
    const alerts = reconcileAlerts([], 1200, 1000);
    expect(alerts.map((alert) => alert.level)).toEqual(["warning", "critical"]);
    expect(alerts[0].message).toBe("Warning: 120% of budget used");
    expect(alerts[1].message).toBe("Critical: 120% of budget used");
  });

  it("keeps existing alert records, updates their message and drops stale levels", () => {
    const previous = [
      { id: "a1", level: "warning", message: "old", createdAt: "t1" },
      { id: "a2", level: "critical", message: "old", createdAt: "t2" },
    ];

    const warningOnly = reconcileAlerts(previous, 900, 1000);
    expect(warningOnly).toHaveLength(1);
    expect(warningOnly[0]).toMatchObject({
      id: "a1",
      level: "warning",
      message: "Warning: 90% of budget used",
      createdAt: "t1",
    });

    expect(reconcileAlerts(previous, 500, 1000)).toEqual([]);
  });
});

describe("groupBy", () => {
  it("totals entries per service with 2-decimal rounding", () => {
    const entries = [
      { service: "EC2", amount: 300 },
      { service: "S3", amount: 0.1 },
      { service: "EC2", amount: 200.1 },
      { service: "S3", amount: 0.2 },
    ];

    expect(groupBy(entries, "service")).toEqual({
      EC2: 500.1,
      S3: 0.3,
    });
  });

  it("returns an empty object for no entries", () => {
    expect(groupBy([], "service")).toEqual({});
  });
});
