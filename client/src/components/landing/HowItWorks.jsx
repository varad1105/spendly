const STEPS = [
  {
    title: "Set up",
    description: "An admin creates teams, services, and monthly budgets.",
  },
  {
    title: "Log costs",
    description:
      "Team members enter their cloud spend (provider, service, amount, date).",
  },
  {
    title: "Spendly checks",
    description:
      "Every new entry recalculates budget usage and creates an alert when a threshold is crossed, once per level, with no duplicates.",
  },
  {
    title: "Review and act",
    description:
      "Use the dashboard charts and alerts page to spot trends and act.",
  },
];

const HowItWorks = () => (
  <section id="how-it-works" className="scroll-mt-24 py-16 sm:py-20">
    <div className="mx-auto max-w-7xl px-6">
      <h2 className="text-2xl font-semibold text-ink sm:text-3xl">
        How it works
      </h2>

      <div className="relative mt-10">
        <div
          className="absolute bottom-5 left-5 top-5 w-0.5 bg-border md:hidden"
          aria-hidden="true"
        />
        <div
          className="absolute left-[12.5%] right-[12.5%] top-5 hidden h-0.5 bg-border md:block"
          aria-hidden="true"
        />

        <ol className="grid gap-8 md:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative flex gap-4 md:block">
              <div className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-4 border-page bg-brand text-sm font-bold text-ink">
                {index + 1}
              </div>
              <div className="pt-0.5 md:pt-4">
                <h3 className="text-base font-semibold text-ink">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-ink/80">
                  {step.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  </section>
);

export default HowItWorks;
