const Footer = () => (
  <footer id="footer" className="bg-navy py-10 text-surface">
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="flex items-center gap-2 text-lg font-bold text-surface">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-ink">
            S
          </span>
          Spendly
        </p>
        <p className="mt-2 max-w-xl text-sm leading-6 text-page/80">
          Spendly helps teams track cloud spend by service and team, set monthly
          budgets, and get automatic alerts before costs get out of control.
        </p>
      </div>
      <p className="text-sm text-page/70">
        Built with MongoDB, Express, React, and Node.js
      </p>
    </div>
  </footer>
);

export default Footer;
