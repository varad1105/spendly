import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { isDemoUser } from "../hooks/useDemoLogin";
import { ALERTS_CHANGED_EVENT } from "../utils/alertEvents";
import { useToast } from "./Toast";
import Button from "./Button";

// Links every logged-in user sees.
const NAV_LINKS = [
  { to: "/dashboard", label: "Dashboard", end: true },
  { to: "/costs", label: "Costs" },
  { to: "/budgets", label: "Budgets" },
  { to: "/alerts", label: "Alerts" },
];

// Extra link only admins see.
const ADMIN_LINK = { to: "/admin", label: "Admin" };

/**
 * App shell for every protected page: top navbar + <Outlet /> for the page.
 * Responsive: full nav on desktop, collapsible menu on mobile.
 */
const Layout = () => {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadAlerts, setUnreadAlerts] = useState(0);

  const links = user?.role === "admin" ? [...NAV_LINKS, ADMIN_LINK] : NAV_LINKS;

  // Keep the navbar bell badge in sync: refresh on navigation, on window
  // focus, and whenever a page signals that alerts changed (marking an alert
  // read, adding/editing costs or budgets, etc.) while staying on the page.
  useEffect(() => {
    let cancelled = false;

    const loadUnreadAlerts = async () => {
      try {
        const response = await api.get("/alerts", { params: { unread: true } });
        if (cancelled) return;
        const count = response.data?.count ?? response.data?.data?.length ?? 0;
        setUnreadAlerts(Number(count) || 0);
      } catch {
        if (!cancelled) setUnreadAlerts(0);
      }
    };

    const handleAlertsChanged = () => {
      loadUnreadAlerts();
    };

    loadUnreadAlerts();
    window.addEventListener(ALERTS_CHANGED_EVENT, handleAlertsChanged);
    window.addEventListener("focus", handleAlertsChanged);

    return () => {
      cancelled = true;
      window.removeEventListener(ALERTS_CHANGED_EVENT, handleAlertsChanged);
      window.removeEventListener("focus", handleAlertsChanged);
    };
  }, [location.pathname]);

  // Navbar is navy, so the active pill uses the mint tint with brand-text for
  // contrast; inactive links are slate-300 and brighten to white on hover.
  const linkClass = ({ isActive }) =>
    [
      "block rounded-lg px-3 py-2 text-sm font-medium transition-colors",
      isActive
        ? "bg-tint text-brand-text"
        : "text-nav-muted hover:bg-surface/10 hover:text-surface",
    ].join(" ");

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    showToast("You have been logged out", "info");
    navigate("/login", { replace: true });
  };

  // Logout link in the demo banner: the <Link> handles navigation to /login.
  const handleDemoLogout = () => {
    logout();
    setMenuOpen(false);
    showToast("You have been logged out", "info");
  };

  const demoMode = isDemoUser(user);

  // Small reusable block showing the user's name and role.
  const userInfo = (
    <div className="text-right">
      <p className="text-sm font-medium text-surface">{user?.name}</p>
      <p className="text-xs capitalize text-page/70">{user?.role}</p>
    </div>
  );

  // Bell link with the unread alert count badge (danger colour).
  const alertBell = (
    <Link
      to="/alerts"
      aria-label={unreadAlerts > 0 ? `Alerts (${unreadAlerts} unread)` : "Alerts"}
      className="relative rounded-lg p-2 text-nav-muted transition hover:bg-surface/10 hover:text-surface"
    >
      <svg
        className="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M15 17h5l-1.405-1.405A2.032 2.032 0 0 1 18 14.158V11a6.002 6.002 0 0 0-4-5.659V5a2 2 0 1 0-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9" />
      </svg>
      {unreadAlerts > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-none text-ink">
          {unreadAlerts > 99 ? "99+" : unreadAlerts}
        </span>
      )}
    </Link>
  );

  return (
    <div className="min-h-screen bg-page">
      <header className="sticky top-0 z-30 w-full bg-navy shadow-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          {/* Brand + desktop navigation */}
          <div className="flex items-center gap-8">
            <Link to="/dashboard" className="flex items-center gap-2 text-lg font-bold text-surface">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-ink">
                S
              </span>
              Spendly
            </Link>

            <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
              {links.map((link) => (
                <NavLink key={link.to} to={link.to} end={link.end} className={linkClass}>
                  {link.label}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Alerts, user + logout (desktop) */}
          <div className="hidden items-center gap-4 lg:flex">
            {alertBell}
            {userInfo}
            <Button variant="outline" size="sm" onClick={handleLogout}>
              Logout
            </Button>
          </div>

          {/* Alert bell + hamburger button (mobile/tablet) */}
          <div className="flex items-center gap-1 lg:hidden">
            {alertBell}
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-label="Toggle navigation menu"
              className="rounded-lg p-2 text-nav-muted transition hover:bg-surface/10 hover:text-surface"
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
        </div>

        {/* Mobile menu, shown under the navbar when toggled */}
        {menuOpen && (
          <div className="border-t border-surface/10 bg-navy px-4 py-3 lg:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={linkClass}
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>

            <div className="mt-3 flex items-center justify-between border-t border-surface/10 pt-3">
              {userInfo}
              <Button variant="outline" size="sm" onClick={handleLogout}>
                Logout
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* Slim notice shown only when the seeded demo account is logged in */}
      {demoMode && (
        <div className="border-b border-border bg-tint">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-6 py-2 text-sm text-ink">
            <p>You are viewing demo data. Feel free to add entries.</p>
            <Link
              to="/login"
              onClick={handleDemoLogout}
              className="font-semibold text-brand-text underline underline-offset-2 hover:text-ink"
            >
              Logout
            </Link>
          </div>
        </div>
      )}

      {/* The current page renders here */}
      <main className="mx-auto max-w-7xl p-6">
        <Outlet />
      </main>
    </div>
  );
};

export default Layout;
