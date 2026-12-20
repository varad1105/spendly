const FEATURES = [
  "Dashboard charts",
  "Budgets",
  "Smart alerts",
  "Teams and services",
  "Role-based access",
  "Filters and pagination",
];

const Features = () => (
  <section id="features" className="scroll-mt-24 py-16 sm:py-20">
    <div className="mx-auto max-w-7xl px-6">
      <h2 className="text-2xl font-semibold text-ink sm:text-3xl">
        Features
      </h2>

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature) => (
          <li
            key={feature}
            className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm"
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-tint text-brand-text"
              aria-hidden="true"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M16.704 5.29a.75.75 0 010 1.06l-7.5 7.5a.75.75 0 01-1.06 0l-3.5-3.5a.75.75 0 111.06-1.06l2.97 2.97 6.97-6.97a.75.75 0 011.06 0z"
                  clipRule="evenodd"
                />
              </svg>
            </span>
            <h3 className="text-sm font-semibold text-ink">{feature}</h3>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export default Features;
