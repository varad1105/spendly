import { useState } from "react";
import { Link } from "react-router-dom";

import useDemoLogin from "../hooks/useDemoLogin";
import Button from "./Button";

const ANCHOR_LINKS = [
  { href: "#objectives", label: "Objectives" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#try-it", label: "Try it" },
];

const PRIMARY_LINK_CLASS =
  "inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-ink shadow-sm transition-colors hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const OUTLINE_LINK_CLASS =
  "inline-flex items-center justify-center rounded-lg border border-surface/40 px-4 py-2 text-sm font-medium text-surface transition-colors hover:bg-surface/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const PublicNavbar = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const { demoLoading, demoError, tryDemoLogin } = useDemoLogin();
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="sticky top-0 z-40 w-full bg-navy shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <Link
          to="/"
          onClick={closeMenu}
          className="flex items-center gap-2 text-lg font-bold text-surface"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-ink">
            S
          </span>
          Spendly
        </Link>

        <nav
          className="hidden items-center gap-1 lg:flex"
          aria-label="Public navigation"
        >
          {ANCHOR_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-nav-muted transition-colors hover:bg-surface/10 hover:text-surface"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Link to="/login" className={OUTLINE_LINK_CLASS}>
            Login
          </Link>
          <Link to="/register" className={PRIMARY_LINK_CLASS}>
            Get started
          </Link>
          <Button
            variant="outline"
            size="sm"
            loading={demoLoading}
            disabled={demoLoading}
            onClick={tryDemoLogin}
          >
            Try live demo
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="public-mobile-menu"
          aria-label="Toggle navigation menu"
          className="rounded-lg p-2 text-nav-muted transition hover:bg-surface/10 hover:text-surface lg:hidden"
        >
          <svg
            className="h-6 w-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            {menuOpen ? (
              <path d="M6 6l12 12M18 6L6 18" />
            ) : (
              <path d="M4 7h16M4 12h16M4 17h16" />
            )}
          </svg>
        </button>
      </div>

      {demoError && (
        <div
          role="alert"
          className="border-t border-danger bg-danger-bg px-6 py-2 text-center text-sm font-medium text-ink"
        >
          {demoError}
        </div>
      )}

      {menuOpen && (
        <div
          id="public-mobile-menu"
          className="border-t border-surface/10 bg-navy px-6 py-4 lg:hidden"
        >
          <nav
            className="flex flex-col gap-1"
            aria-label="Mobile public navigation"
          >
            {ANCHOR_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={closeMenu}
                className="rounded-lg px-3 py-2 text-sm font-medium text-nav-muted transition-colors hover:bg-surface/10 hover:text-surface"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-surface/10 pt-4">
            <Link to="/login" onClick={closeMenu} className={OUTLINE_LINK_CLASS}>
              Login
            </Link>
            <Link
              to="/register"
              onClick={closeMenu}
              className={PRIMARY_LINK_CLASS}
            >
              Get started
            </Link>
            <Button
              variant="outline"
              size="sm"
              fullWidth
              loading={demoLoading}
              disabled={demoLoading}
              onClick={tryDemoLogin}
            >
              Try live demo
            </Button>
          </div>
        </div>
      )}
    </header>
  );
};

export default PublicNavbar;
