// Pure helpers behind the admin-only "Add sample entries" button on Costs.

export const SAMPLE_ENTRY_COUNT = 5;

// Five distinct amounts, one per sample entry (all above the 0.01 minimum).
export const SAMPLE_AMOUNTS = [125.5, 84.25, 240.75, 65.25, 49.5];

const padTwoDigits = (value) => String(value).padStart(2, "0");

/**
 * Returns five "YYYY-MM-DD" dates inside the current UTC month (the same
 * month the server uses for budgets). Dates are spread from the 1st up to
 * today, so they are never in the future. In the first four days of a month
 * there are fewer than five days so far, so some entries share a date rather
 * than being placed tomorrow.
 */
export const getSampleEntryDates = (now = new Date()) => {
  const year = now.getUTCFullYear();
  const monthIndex = now.getUTCMonth();
  const lastDay = now.getUTCDate();

  return Array.from({ length: SAMPLE_ENTRY_COUNT }, (_, index) => {
    const day = Math.min(
      lastDay,
      Math.round(1 + ((lastDay - 1) * index) / (SAMPLE_ENTRY_COUNT - 1))
    );
    return `${year}-${padTwoDigits(monthIndex + 1)}-${padTwoDigits(day)}`;
  });
};

/**
 * Builds the five POST /api/costs payloads from the first available team
 * and the first five services. Returns { entries, error } so the page can
 * show a friendly message when the reference data is missing.
 */
export const buildSampleEntries = (team, services, now = new Date()) => {
  if (!team?._id) {
    return {
      entries: [],
      error:
        "No team is available yet. Create a team before adding sample entries.",
    };
  }

  const sampleServices = (Array.isArray(services) ? services : [])
    .filter((service) => service?._id)
    .slice(0, SAMPLE_ENTRY_COUNT);

  if (sampleServices.length < SAMPLE_ENTRY_COUNT) {
    const count = sampleServices.length;
    return {
      entries: [],
      error: `Adding sample entries needs ${SAMPLE_ENTRY_COUNT} different services, but only ${count} ${
        count === 1 ? "is" : "are"
      } available. Create more services first.`,
    };
  }

  const dates = getSampleEntryDates(now);
  const entries = sampleServices.map((service, index) => ({
    team: team._id,
    service: service._id,
    amount: SAMPLE_AMOUNTS[index],
    date: dates[index],
    notes: "Sample entry",
  }));

  return { entries, error: null };
};
