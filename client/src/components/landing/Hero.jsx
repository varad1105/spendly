import useDemoLogin from "../../hooks/useDemoLogin";
import Button from "../Button";

const PRIMARY_LINK_CLASS =
  "inline-flex items-center justify-center rounded-lg bg-brand px-5 py-2.5 text-base font-medium text-ink shadow-sm transition-colors hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const BudgetIllustration = () => (
  <svg
    viewBox="0 0 460 300"
    role="img"
    aria-label="Illustration of a monthly budget card showing $850 of $1,000 spent, an 85 percent progress bar, and a warning badge."
    className="h-auto w-full max-w-lg"
  >
    <title>Monthly budget at 85% with a warning badge</title>
    <rect
      x="20"
      y="20"
      width="420"
      height="260"
      rx="20"
      fill="var(--color-surface)"
      stroke="var(--color-border)"
    />
    <text
      x="48"
      y="66"
      fill="var(--color-muted)"
      fontSize="14"
      fontFamily="Inter, sans-serif"
    >
      Monthly budget
    </text>
    <text
      x="48"
      y="104"
      fill="var(--color-ink)"
      fontSize="26"
      fontWeight="700"
      fontFamily="Inter, sans-serif"
    >
      $850 of $1,000
    </text>
    <rect
      x="48"
      y="132"
      width="364"
      height="16"
      rx="8"
      fill="var(--color-border)"
    />
    <rect
      x="48"
      y="132"
      width="309.4"
      height="16"
      rx="8"
      fill="var(--color-warning)"
    />
    <text
      x="48"
      y="176"
      fill="var(--color-ink)"
      fontSize="14"
      fontWeight="600"
      fontFamily="Inter, sans-serif"
    >
      85% used
    </text>
    <rect
      x="48"
      y="202"
      width="364"
      height="52"
      rx="12"
      fill="var(--color-warning-bg)"
      stroke="var(--color-warning)"
    />
    <circle cx="72" cy="228" r="6" fill="var(--color-warning)" />
    <text
      x="90"
      y="233"
      fill="var(--color-ink)"
      fontSize="14"
      fontWeight="600"
      fontFamily="Inter, sans-serif"
    >
      Warning: 85% of budget used
    </text>
  </svg>
);

const Hero = () => {
  const { demoLoading, demoError, tryDemoLogin } = useDemoLogin();

  return (
    <section id="hero" className="bg-navy text-surface">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-20 lg:grid-cols-2 lg:py-28">
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-surface sm:text-5xl">
            Know what your cloud costs are. Get warned before the bill arrives.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-surface/85 sm:text-lg">
            Spendly helps teams track cloud spend by service and team, set
            monthly budgets, and get automatic alerts before costs get out of
            control.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a href="#try-it" className={PRIMARY_LINK_CLASS}>
              Try it now
            </a>
            <Button
              variant="outline"
              size="lg"
              loading={demoLoading}
              disabled={demoLoading}
              onClick={tryDemoLogin}
            >
              Try live demo
            </Button>
          </div>

          {demoError && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-danger bg-danger-bg px-4 py-2 text-sm font-medium text-ink"
            >
              {demoError}
            </p>
          )}
        </div>

        <div className="flex justify-center lg:justify-end">
          <BudgetIllustration />
        </div>
      </div>
    </section>
  );
};

export default Hero;
