import { Link } from "react-router-dom";

import useDemoLogin from "../../hooks/useDemoLogin";
import Button from "../Button";

const PRIMARY_LINK_CLASS =
  "inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-ink shadow-sm transition-colors hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const OUTLINE_LINK_CLASS =
  "inline-flex items-center justify-center rounded-lg border border-surface/40 px-4 py-2 text-sm font-medium text-surface transition-colors hover:bg-surface/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const CTA = () => {
  const { demoLoading, demoError, tryDemoLogin } = useDemoLogin();

  return (
    <section id="cta" className="scroll-mt-24 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-6">
        <div className="rounded-xl bg-navy px-6 py-12 text-center shadow-sm sm:px-12">
          <h2 className="text-2xl font-semibold text-surface sm:text-3xl">
            Ready to try it?
          </h2>

          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:items-center">
            <Link to="/register" className={PRIMARY_LINK_CLASS}>
              Get started
            </Link>
            <Link to="/login" className={OUTLINE_LINK_CLASS}>
              Login
            </Link>
            <Button
              variant="outline"
              size="md"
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
              className="mx-auto mt-4 max-w-xl rounded-lg border border-danger bg-danger-bg px-4 py-2 text-sm font-medium text-ink"
            >
              {demoError}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};

export default CTA;
