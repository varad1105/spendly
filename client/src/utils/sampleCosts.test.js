import { describe, expect, it } from "vitest";

import {
  SAMPLE_AMOUNTS,
  SAMPLE_ENTRY_COUNT,
  buildSampleEntries,
  getSampleEntryDates,
} from "./sampleCosts";

const TEAM = { _id: "team-1", name: "Platform" };

const makeServices = (count) =>
  Array.from({ length: count }, (_, index) => ({
    _id: `service-${index + 1}`,
    name: `Service ${index + 1}`,
  }));

describe("getSampleEntryDates", () => {
  it("returns five distinct valid dates in the current month, not in the future", () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const dates = getSampleEntryDates(now);

    expect(dates).toHaveLength(5);
    expect(new Set(dates).size).toBe(5);
    dates.forEach((date) => {
      expect(date).toMatch(/^2026-12-\d{2}$/);
      expect(date <= "2026-12-20").toBe(true);
    });
  });

  it("never uses future dates early in the month", () => {
    const dates = getSampleEntryDates(new Date("2026-03-03T10:00:00.000Z"));
    expect(dates).toHaveLength(5);
    dates.forEach((date) => {
      expect(date >= "2026-03-01").toBe(true);
      expect(date <= "2026-03-03").toBe(true);
    });

    // On the 1st every sample entry must be dated the 1st.
    expect(getSampleEntryDates(new Date("2026-03-01T00:10:00.000Z"))).toEqual([
      "2026-03-01",
      "2026-03-01",
      "2026-03-01",
      "2026-03-01",
      "2026-03-01",
    ]);
  });

  it("stays inside February including in a short month", () => {
    const dates = getSampleEntryDates(new Date("2026-02-28T23:00:00.000Z"));
    expect(dates).toHaveLength(5);
    expect(new Set(dates).size).toBe(5);
    dates.forEach((date) => expect(date).toMatch(/^2026-02-(0[1-9]|1\d|2[0-8])$/));
  });

  it("uses the UTC month of the current instant", () => {
    const dates = getSampleEntryDates(new Date("2025-12-31T23:59:59.000Z"));
    dates.forEach((date) => expect(date.startsWith("2025-12-")).toBe(true));
  });
});

describe("buildSampleEntries", () => {
  it("builds five entries from the first team and first five services", () => {
    const services = makeServices(6);
    const now = new Date("2026-12-20T12:00:00.000Z");
    const { entries, error } = buildSampleEntries(TEAM, services, now);

    expect(error).toBeNull();
    expect(entries).toHaveLength(SAMPLE_ENTRY_COUNT);
    expect(entries).toHaveLength(5);

    const serviceIds = entries.map((entry) => entry.service);
    expect(serviceIds).toEqual([
      "service-1",
      "service-2",
      "service-3",
      "service-4",
      "service-5",
    ]);
    expect(new Set(serviceIds).size).toBe(5);

    const amounts = entries.map((entry) => entry.amount);
    expect(amounts).toEqual(SAMPLE_AMOUNTS);
    expect(new Set(amounts).size).toBe(5);
    amounts.forEach((amount) => expect(amount).toBeGreaterThanOrEqual(0.01));

    const dates = entries.map((entry) => entry.date);
    expect(new Set(dates).size).toBe(5);
    dates.forEach((date) => expect(date.startsWith("2026-12-")).toBe(true));

    entries.forEach((entry) => {
      expect(entry.team).toBe("team-1");
      expect(entry.notes).toBe("Sample entry");
    });
  });

  it("returns a friendly error when no team is available", () => {
    const { entries, error } = buildSampleEntries(null, makeServices(5));
    expect(entries).toEqual([]);
    expect(error).toMatch(/no team is available/i);
  });

  it("returns a friendly error when fewer than five services exist", () => {
    const { entries, error } = buildSampleEntries(TEAM, makeServices(3));
    expect(entries).toEqual([]);
    expect(error).toMatch(/needs 5 different services/i);
    expect(error).toMatch(/only 3 are available/i);
  });

  it("handles a missing services list", () => {
    const { entries, error } = buildSampleEntries(TEAM, null);
    expect(entries).toEqual([]);
    expect(error).toMatch(/only 0 are available/i);
  });
});
