import { describe, expect, it } from "vitest";

import { CHART_COLORS, getChartColor } from "./chartColors";

describe("chart colours", () => {
  it("provides a distinct colour for at least the seven seeded services", () => {
    const seeded = Array.from({ length: 7 }, (_, index) => getChartColor(index));
    expect(new Set(seeded).size).toBe(7);
  });

  it("keeps generating unique colours beyond the fixed palette", () => {
    const many = Array.from({ length: 25 }, (_, index) => getChartColor(index));
    expect(new Set(many).size).toBe(25);
    expect(CHART_COLORS).toHaveLength(8);
  });
});
