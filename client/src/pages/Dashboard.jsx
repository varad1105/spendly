import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import api, { getErrorMessage } from "../services/api";
import {
  formatCompactCurrency,
  formatCurrency,
  formatMonthYear,
} from "../services/format";
import Button from "../components/Button";
import Loader from "../components/Loader";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";

// Chart palette, in the required order: brand, accent, navy, slate, warning,
// indigo. These resolve to the design tokens defined in index.css.
const CHART_COLORS = [
  "var(--color-brand)",
  "var(--color-accent)",
  "var(--color-navy)",
  "var(--color-chart-slate)",
  "var(--color-warning)",
  "var(--color-chart-indigo)",
];

// Colours for the budget progress bars, matching the Budgets page.
const STATUS_STYLES = {
  green: { bar: "bg-brand", track: "bg-border", text: "text-brand-text", label: "On track" },
  yellow: { bar: "bg-warning", track: "bg-border", text: "text-warning", label: "Warning" },
  red: { bar: "bg-danger", track: "bg-border", text: "text-danger", label: "Over budget" },
};

// Shared chart styling so all three charts look consistent.
const AXIS_TICK = { fontSize: 12, fill: "var(--color-muted)" };
const AXIS_LINE = { stroke: "var(--color-border)" };
const GRID_STROKE = "var(--color-border)";
const TOOLTIP_STYLE = {
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: "0.75rem",
  color: "var(--color-ink)",
};
const TOOLTIP_LABEL_STYLE = { color: "var(--color-ink)", fontWeight: 600 };
const TOOLTIP_ITEM_STYLE = { color: "var(--color-ink)" };

/**
 * Turns percentChange from the summary endpoint into display values.
 *   null  -> last month had no spend, so a percentage is undefined
 *   0     -> unchanged
 *   > 0   -> more spend than last month (shown in red: spending went up)
 *   < 0   -> less spend than last month (shown in green)
 */
const describePercentChange = (percentChange) => {
  if (percentChange === null || percentChange === undefined) {
    return {
      value: "N/A",
      helper: "No spend last month to compare",
      tone: "text-ink",
    };
  }

  if (percentChange === 0) {
    return { value: "0%", helper: "Same as last month", tone: "text-ink" };
  }

  const isIncrease = percentChange > 0;
  return {
    value: isIncrease
      ? `↑ +${percentChange}%`
      : `↓ ${Math.abs(percentChange)}%`,
    helper: isIncrease ? "More spend than last month" : "Less spend than last month",
    tone: isIncrease ? "text-danger" : "text-brand-text",
  };
};

// Summary card used for the four figures at the top.
const SummaryCard = ({ label, value, helper, tone = "text-ink", footer = null }) => (
  <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
    <p className="text-sm font-medium text-muted">{label}</p>
    <p className={`mt-2 text-2xl font-bold tabular-nums tracking-tight ${tone}`}>{value}</p>
    {helper && <p className="mt-1 text-xs text-muted">{helper}</p>}
    {footer && <div className="mt-3">{footer}</div>}
  </div>
);

// White card wrapper with a title and optional subtitle.
const Panel = ({ title, subtitle, children }) => (
  <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
    <div className="mb-4">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
    </div>
    {children}
  </section>
);

const Dashboard = () => {
  // All five endpoint payloads, loaded together. null while nothing is loaded.
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const loadDashboard = async () => {
      setLoading(true);
      setError(null);

      try {
        // Fetch everything in parallel: if any request fails, Promise.all
        // rejects and we show a single error with a Retry button.
        const [summaryRes, trendRes, byServiceRes, byTeamRes, budgetRes] =
          await Promise.all([
            api.get("/dashboard/summary"),
            api.get("/dashboard/trend", { params: { months: 6 } }),
            api.get("/dashboard/by-service"),
            api.get("/dashboard/by-team"),
            api.get("/dashboard/budget-status"),
          ]);

        if (cancelled) return;

        setData({
          summary: summaryRes.data.data, // { thisMonth, lastMonth, percentChange, unreadAlerts }
          trend: trendRes.data.data, // [{ label, total }] (always 6 entries)
          byService: byServiceRes.data.data, // [{ name, provider, total }]
          byTeam: byTeamRes.data.data, // [{ name, total }]
          budgets: budgetRes.data.data, // [{ ...budget, spent, remaining, percentUsed, status }]
        });
      } catch (err) {
        if (cancelled) return;
        setError(getErrorMessage(err, "Could not load the dashboard."));
        setData(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadDashboard();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // ---------- Loading / error states ----------

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-ink">Dashboard</h1>
        <div className="rounded-xl border border-border bg-surface shadow-sm">
          <Loader label="Loading your dashboard..." />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-ink">Dashboard</h1>
        <div className="rounded-xl border border-border bg-surface p-6 shadow-sm">
          <ErrorMessage message={error || "Could not load the dashboard."} />
          <div className="mt-4 text-center">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const { summary, trend, byService, byTeam, budgets } = data;

  // ---------- Derived values for the charts ----------

  const change = describePercentChange(summary.percentChange);
  const unreadAlerts = Number(summary.unreadAlerts) || 0;

  // Empty-data checks
  const trendIsEmpty = trend.every((month) => !month.total);
  const serviceTotal = byService.reduce((sum, item) => sum + item.total, 0);

  // ---------- Render ----------

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-semibold text-ink">Dashboard</h1>
        <p className="mt-1 text-sm text-muted">
          A quick look at your cloud spending and budget health.
        </p>
      </div>

      {/* ---------- Four summary cards ---------- */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          label="This month"
          value={formatCurrency(summary.thisMonth)}
          helper="Total spend so far this month"
        />
        <SummaryCard
          label="Last month"
          value={formatCurrency(summary.lastMonth)}
          helper="Total spend last month"
        />
        <SummaryCard
          label="Change vs last month"
          value={change.value}
          helper={change.helper}
          tone={change.tone}
        />
        <SummaryCard
          label="Unread alerts"
          value={unreadAlerts}
          helper={unreadAlerts > 0 ? "Budgets need your attention" : "You're all caught up"}
          tone={unreadAlerts > 0 ? "text-danger" : "text-ink"}
          footer={
            <Link
              to="/alerts"
              className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline"
            >
              View alerts
              <span aria-hidden="true">&rarr;</span>
            </Link>
          }
        />
      </div>

      {/* ---------- Monthly trend line chart ---------- */}
      <Panel title="Monthly spend trend" subtitle="Total spend over the last 6 months">
        {trendIsEmpty ? (
          <EmptyState
            title="No spending in the last 6 months"
            message="Once cost entries are logged, your monthly trend will appear here."
            action={
              <Link to="/costs">
                <Button variant="secondary" size="sm">
                  Go to cost entries
                </Button>
              </Link>
            }
          />
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={trend} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="trendAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
              <XAxis
                dataKey="label"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={AXIS_LINE}
                padding={{ left: 8, right: 8 }}
              />
              <YAxis
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={formatCompactCurrency}
              />
              <Tooltip
                formatter={(value) => [formatCurrency(value), "Spend"]}
                contentStyle={TOOLTIP_STYLE}
                labelStyle={TOOLTIP_LABEL_STYLE}
                itemStyle={TOOLTIP_ITEM_STYLE}
              />
              <Area
                type="monotone"
                dataKey="total"
                stroke="none"
                fill="url(#trendAreaFill)"
              />
              <Line
                type="monotone"
                dataKey="total"
                stroke="var(--color-accent)"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: "var(--color-accent)", strokeWidth: 0 }}
                activeDot={{
                  r: 5,
                  fill: "var(--color-accent)",
                  stroke: "var(--color-surface)",
                  strokeWidth: 2,
                }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </Panel>

      {/* ---------- By-service donut + by-team bar ---------- */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Donut chart: spend by service */}
        <Panel title="Spend by service" subtitle="All-time total per service">
          {byService.length === 0 ? (
            <EmptyState
              title="No service spending yet"
              message="Spend per service will appear as soon as cost entries exist."
            />
          ) : (
            <div className="flex flex-col items-center gap-6 sm:flex-row">
              {/* Chart with the grand total shown in the donut hole */}
              <div className="relative w-full sm:w-1/2">
                <ResponsiveContainer width="100%" height={230}>
                  <PieChart>
                    <Pie
                      data={byService}
                      dataKey="total"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={94}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {byService.map((entry, index) => (
                        <Cell
                          key={`${entry.name}-${entry.provider}-${index}`}
                          fill={CHART_COLORS[index % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [formatCurrency(value), name]}
                      contentStyle={TOOLTIP_STYLE}
                      labelStyle={TOOLTIP_LABEL_STYLE}
                      itemStyle={TOOLTIP_ITEM_STYLE}
                    />
                  </PieChart>
                </ResponsiveContainer>

                {/* Centred overlay inside the donut hole (ignores mouse events) */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xs text-muted">Total</span>
                  <span className="text-lg font-bold text-ink">
                    {formatCompactCurrency(serviceTotal)}
                  </span>
                </div>
              </div>

              {/* Custom legend: colour dot, name, provider, amount, share */}
              <ul className="w-full space-y-2.5 sm:w-1/2">
                {byService.map((entry, index) => (
                  <li
                    key={`${entry.name}-${entry.provider}-${index}`}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">
                          {entry.name}
                        </span>
                        <span className="block text-xs text-muted">
                          {entry.provider}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-semibold tabular-nums text-ink">
                        {formatCurrency(entry.total)}
                      </span>
                      <span className="block text-xs text-muted">
                        {serviceTotal > 0
                          ? `${Math.round((entry.total / serviceTotal) * 100)}%`
                          : "0%"}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        {/* Bar chart: spend by team */}
        <Panel title="Spend by team" subtitle="All-time total per team">
          {byTeam.length === 0 ? (
            <EmptyState
              title="No team spending yet"
              message="Spend per team will appear as soon as cost entries exist."
            />
          ) : (
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={byTeam} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={AXIS_LINE}
                />
                <YAxis
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tickFormatter={formatCompactCurrency}
                />
                <Tooltip
                  formatter={(value) => [formatCurrency(value), "Spend"]}
                  cursor={{ fill: "var(--color-accent)", fillOpacity: 0.06 }}
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={TOOLTIP_LABEL_STYLE}
                  itemStyle={TOOLTIP_ITEM_STYLE}
                />
                <Bar
                  dataKey="total"
                  fill="var(--color-accent)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={56}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Panel>
      </div>

      {/* ---------- Budget progress list ---------- */}
      <Panel title="Budget progress" subtitle="Spent vs limit for every budget">
        {budgets.length === 0 ? (
          <EmptyState
            title="No budgets yet"
            message="Create a budget and its progress will show up here."
            action={
              <Link to="/budgets">
                <Button variant="secondary" size="sm">
                  Go to budgets
                </Button>
              </Link>
            }
          />
        ) : (
          <ul className="space-y-2">
            {budgets.map((budget) => {
              const statusKey = STATUS_STYLES[budget.status] ? budget.status : "green";
              const styles = STATUS_STYLES[statusKey];
              const isHealthy = statusKey === "green";
              const barWidth = Math.min(Math.max(budget.percentUsed, 0), 100);
              const remaining = Number(budget.remaining) || 0;

              return (
                <li
                  key={budget._id}
                  className={`rounded-lg px-3 py-3 ${isHealthy ? "bg-tint" : ""}`}
                >
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {budget.team?.name || "Unknown team"}
                        <span className="font-normal text-muted">
                          {" "}
                          · {budget.service ? budget.service.name : "All services"}
                        </span>
                      </p>
                      <p className="text-xs text-muted">
                        {formatMonthYear(budget.month, budget.year)}
                      </p>
                    </div>

                    <p className="text-sm tabular-nums text-muted">
                      <span className="font-semibold text-ink">
                        {formatCurrency(budget.spent)}
                      </span>{" "}
                      of {formatCurrency(budget.monthlyLimit)}
                      <span className={`ml-2 font-semibold ${styles.text}`}>
                        {budget.percentUsed}%
                      </span>
                    </p>
                  </div>

                  {/* Progress bar */}
                  <div
                    className={`mt-2 h-2.5 w-full overflow-hidden rounded-full ${styles.track}`}
                    role="progressbar"
                    aria-valuenow={budget.percentUsed}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${budget.team?.name || "Budget"} usage`}
                  >
                    <div
                      className={`h-full rounded-full transition-all ${styles.bar}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={`font-semibold ${styles.text}`}>{styles.label}</span>
                    <span className={remaining < 0 ? "text-danger" : "text-muted"}>
                      {remaining < 0
                        ? `Over by ${formatCurrency(Math.abs(remaining))}`
                        : `${formatCurrency(remaining)} remaining`}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
};

export default Dashboard;
