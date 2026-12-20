const OBJECTIVES = [
  {
    title: "Visibility",
    description: "See where every dollar goes across teams and services.",
  },
  {
    title: "Control",
    description: "Set monthly budgets for each team or service.",
  },
  {
    title: "Early warning",
    description:
      "Get a warning at 80% and a critical alert at 100% of a budget.",
  },
  {
    title: "Accountability",
    description:
      "Role-based access shows who logged what and who can change it.",
  },
];

const Objectives = () => (
  <section id="objectives" className="scroll-mt-24 py-16 sm:py-20">
    <div className="mx-auto max-w-7xl px-6">
      <h2 className="text-2xl font-semibold text-ink sm:text-3xl">
        Objectives
      </h2>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {OBJECTIVES.map((objective, index) => (
          <article
            key={objective.title}
            className="rounded-xl border border-border bg-surface p-5 shadow-sm"
          >
            <span
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-tint text-sm font-bold text-brand-text"
              aria-hidden="true"
            >
              {index + 1}
            </span>
            <h3 className="mt-4 text-base font-semibold text-ink">
              {objective.title}
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              {objective.description}
            </p>
          </article>
        ))}
      </div>
    </div>
  </section>
);

export default Objectives;
