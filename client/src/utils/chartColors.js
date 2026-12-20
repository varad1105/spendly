// Chart palette: the six design-system colours first (in the documented
// order), followed by extra distinct tokens, then generated hues for any
// further services so colours never repeat modulo the palette length.
export const CHART_COLORS = [
  "var(--color-brand)",
  "var(--color-accent)",
  "var(--color-navy)",
  "var(--color-chart-slate)",
  "var(--color-warning)",
  "var(--color-chart-indigo)",
  "var(--color-chart-pink)",
  "var(--color-chart-teal)",
];

export const getChartColor = (index) => {
  if (index < CHART_COLORS.length) {
    return CHART_COLORS[index];
  }

  // Golden-angle hue spacing keeps generated colours far apart.
  const hue = Math.round((index * 137.508 + 17) % 360);
  return `hsl(${hue} 65% 52%)`;
};
