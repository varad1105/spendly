import { useEffect, useReducer, useRef, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { formatCurrency } from "../../services/format";
import {
  calcPercent,
  getStatus,
  groupBy,
  reconcileAlerts,
  roundToTwoDecimals,
} from "../../utils/budgetLogic";
import { getChartColor } from "../../utils/chartColors";
import Button from "../Button";
import Input from "../Input";
import Select from "../Select";

const SERVICES = ["EC2", "S3", "RDS", "Lambda", "CloudFront"];

const STATUS_STYLES = {
  green: {
    label: "On track",
    bar: "bg-brand",
    badge: "border-brand bg-tint text-brand-text",
  },
  yellow: {
    label: "Warning",
    bar: "bg-warning",
    badge: "border-warning bg-warning-bg text-ink",
  },
  red: {
    label: "Over budget",
    bar: "bg-danger",
    badge: "border-danger bg-danger-bg text-ink",
  },
};

const ALERT_STYLES = {
  warning: {
    label: "Warning",
    badge: "border-warning bg-warning-bg text-ink",
    dot: "bg-warning",
  },
  critical: {
    label: "Critical",
    badge: "border-danger bg-danger-bg text-ink",
    dot: "bg-danger",
  },
};

const TOOLTIP_STYLE = {
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: "0.75rem",
  color: "var(--color-ink)",
};
const TOOLTIP_LABEL_STYLE = { color: "var(--color-ink)", fontWeight: 600 };
const TOOLTIP_ITEM_STYLE = { color: "var(--color-ink)" };

const INITIAL_STATE = { entries: [], budget: 1000, alerts: [] };

const getTotalSpent = (entries) => {
  return roundToTwoDecimals(
    entries.reduce((sum, entry) => sum + Number(entry.amount || 0), 0)
  );
};

// Adds ids and timestamps to newly generated alerts so they can be listed,
// highlighted briefly, and shown with a time.
const createAlertRecords = (newAlerts, now, startIndex) => {
  return newAlerts.map((alert, index) => ({
    ...alert,
    id: `${now}-${startIndex + index}-${alert.level}`,
    createdAt: new Date(now).toISOString(),
  }));
};

// Reconciles alerts with the new spending total and attaches ids/timestamps
// to any newly required alerts so they can be listed, highlighted and timed.
const mergeAlerts = (existingAlerts, spent, budget, now) => {
  const synced = reconcileAlerts(existingAlerts, spent, budget);
  let newIndex = 0;

  return synced.map((alert) => {
    if (alert.id) return alert;
    const [record] = createAlertRecords(
      [alert],
      now,
      existingAlerts.length + newIndex
    );
    newIndex += 1;
    return record;
  });
};

const budgetReducer = (state, action) => {
  switch (action.type) {
    case "ADD_ENTRY": {
      const entries = [...state.entries, action.payload.entry];
      const spent = getTotalSpent(entries);
      const alerts = mergeAlerts(
        state.alerts,
        spent,
        state.budget,
        action.payload.now
      );

      return {
        ...state,
        entries,
        alerts,
      };
    }

    // Budget changes re-evaluate alerts too, matching the real app: lowering
    // a limit can trigger alerts and raising it can clear them.
    case "SET_BUDGET": {
      const budget = roundToTwoDecimals(action.payload.budget);
      const spent = getTotalSpent(state.entries);
      const alerts = mergeAlerts(
        state.alerts,
        spent,
        budget,
        action.payload.now
      );

      return {
        ...state,
        budget,
        alerts,
      };
    }

    case "REMOVE_ENTRY": {
      const entries = state.entries.filter(
        (entry) => entry.id !== action.payload.id
      );
      const spent = getTotalSpent(entries);
      const alerts = mergeAlerts(
        state.alerts,
        spent,
        state.budget,
        action.payload.now
      );

      return {
        ...state,
        entries,
        alerts,
      };
    }

    case "RESET":
      return { ...INITIAL_STATE, entries: [], alerts: [] };

    default:
      return state;
  }
};

const formatAlertTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
};

const Playground = () => {
  const [state, dispatch] = useReducer(budgetReducer, INITIAL_STATE);
  const { entries, budget, alerts } = state;

  const [budgetInput, setBudgetInput] = useState("1000");
  const [budgetError, setBudgetError] = useState(null);
  const [service, setService] = useState("EC2");
  const [amountInput, setAmountInput] = useState("");
  const [amountError, setAmountError] = useState(null);
  const [highlightIds, setHighlightIds] = useState([]);

  const previousAlertIds = useRef(new Set());
  const entryIdRef = useRef(0);

  // Briefly highlight alerts that were just added.
  useEffect(() => {
    const newIds = alerts
      .filter((alert) => !previousAlertIds.current.has(alert.id))
      .map((alert) => alert.id);
    previousAlertIds.current = new Set(alerts.map((alert) => alert.id));

    if (newIds.length === 0) return undefined;

    setHighlightIds(newIds);
    const timer = setTimeout(() => setHighlightIds([]), 2000);
    return () => clearTimeout(timer);
  }, [alerts]);

  const spent = getTotalSpent(entries);
  const percent = calcPercent(spent, budget);
  const status = getStatus(percent);
  const statusStyles = STATUS_STYLES[status];
  const barWidth = Math.min(Math.max(percent, 0), 100);

  const grouped = groupBy(entries, "service");
  const chartData = Object.entries(grouped).map(([name, total]) => ({
    name,
    total,
  }));
  const orderedAlerts = [...alerts].reverse();

  const nextEntryId = () => {
    entryIdRef.current += 1;
    return `entry-${Date.now()}-${entryIdRef.current}`;
  };

  const addEntry = (entryService, rawAmount) => {
    const amount = roundToTwoDecimals(rawAmount);
    if (!entryService || !Number.isFinite(amount) || amount <= 0) return;

    const now = Date.now();
    dispatch({
      type: "ADD_ENTRY",
      payload: {
        entry: { id: nextEntryId(), service: entryService, amount },
        now,
      },
    });
  };

  const handleBudgetChange = (event) => {
    const value = event.target.value;
    setBudgetInput(value);

    const parsed = Number(value);
    const rounded = roundToTwoDecimals(parsed);

    if (value.trim() === "" || !Number.isFinite(parsed) || rounded <= 0) {
      setBudgetError("Budget must be greater than 0");
      return;
    }

    setBudgetError(null);
    if (rounded !== budget) {
      dispatch({
        type: "SET_BUDGET",
        payload: { budget: rounded, now: Date.now() },
      });
    }
  };

  const handleAddEntry = (event) => {
    event.preventDefault();

    const parsed = Number(amountInput);
    const rounded = roundToTwoDecimals(parsed);

    if (amountInput.trim() === "" || !Number.isFinite(parsed) || rounded <= 0) {
      setAmountError("Amount must be greater than 0");
      return;
    }

    setAmountError(null);
    addEntry(service, rounded);
    setAmountInput("");
  };

  const handlePreset = (preset) => {
    if (preset === "normal") {
      addEntry("EC2", 300);
      addEntry("S3", 200);
      return;
    }

    if (preset === "warning") {
      const target = roundToTwoDecimals(budget * 0.85);
      const delta = roundToTwoDecimals(target - spent);
      if (delta > 0) addEntry("RDS", delta);
      return;
    }

    if (preset === "critical") {
      const target = roundToTwoDecimals(budget * 1.1);
      const delta = roundToTwoDecimals(target - spent);
      if (delta > 0) addEntry("CloudFront", delta);
    }
  };

  const handleRemoveEntry = (id) => {
    dispatch({
      type: "REMOVE_ENTRY",
      payload: { id, now: Date.now() },
    });
  };

  const handleReset = () => {
    dispatch({ type: "RESET" });
    setBudgetInput("1000");
    setBudgetError(null);
    setService("EC2");
    setAmountInput("");
    setAmountError(null);
    setHighlightIds([]);
    previousAlertIds.current = new Set();
  };

  return (
    <section id="try-it" className="scroll-mt-24 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-6">
        <div>
          <h2 className="text-2xl font-semibold text-ink sm:text-3xl">
            Try it
          </h2>
          <p className="mt-2 text-sm text-ink/80">
            Demo runs in your browser. Nothing is saved.
          </p>
        </div>

        <div className="mt-8 rounded-xl border border-border bg-surface p-6 shadow-sm sm:p-8">
          <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
            {/* ---------- Left: controls ---------- */}
            <div className="space-y-6">
              <Input
                id="playground-budget"
                label="Monthly budget"
                type="number"
                min="0.01"
                step="0.01"
                value={budgetInput}
                onChange={handleBudgetChange}
                error={budgetError}
              />

              <form onSubmit={handleAddEntry} noValidate className="space-y-4">
                <h3 className="text-sm font-semibold text-ink">
                  Add an entry
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    id="playground-service"
                    label="Service"
                    value={service}
                    onChange={(event) => setService(event.target.value)}
                  >
                    {SERVICES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </Select>

                  <Input
                    id="playground-amount"
                    label="Amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="0.00"
                    value={amountInput}
                    onChange={(event) => {
                      setAmountInput(event.target.value);
                      if (amountError) setAmountError(null);
                    }}
                    error={amountError}
                  />
                </div>

                <Button type="submit" fullWidth>
                  Add entry
                </Button>
              </form>

              <div>
                <h3 className="text-sm font-semibold text-ink">Presets</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePreset("normal")}
                  >
                    Normal usage
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePreset("warning")}
                  >
                    Cross 80%
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePreset("critical")}
                  >
                    Cross 100%
                  </Button>
                  <Button variant="ghost" size="sm" onClick={handleReset}>
                    Reset
                  </Button>
                </div>
              </div>
            </div>

            {/* ---------- Right: live results ---------- */}
            <div className="space-y-6">
              <div>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-muted">
                      Total spent
                    </p>
                    <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-ink">
                      {formatCurrency(spent)}{" "}
                      <span className="text-base font-medium text-muted">
                        of {formatCurrency(budget)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-bold tabular-nums text-ink">
                      {percent}%
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusStyles.badge}`}
                    >
                      {statusStyles.label}
                    </span>
                  </div>
                </div>

                <div
                  className="mt-3 h-3 w-full overflow-hidden rounded-full bg-border"
                  role="progressbar"
                  aria-label="Budget used"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.min(percent, 100)}
                  aria-valuetext={`${percent}% of budget used`}
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ease-out ${statusStyles.bar}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-ink">Alerts</h3>
                {alerts.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-dashed border-border bg-page px-4 py-3 text-sm text-ink/80">
                    No alerts yet
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2" aria-live="polite">
                    {orderedAlerts.map((alert) => {
                      const styles =
                        ALERT_STYLES[alert.level] || ALERT_STYLES.warning;
                      const isHighlighted = highlightIds.includes(alert.id);

                      return (
                        <li
                          key={alert.id}
                          className={`rounded-lg border p-3 transition-colors duration-500 ${
                            isHighlighted
                              ? "border-accent bg-tint ring-2 ring-accent/30"
                              : "border-border bg-surface"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles.badge}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${styles.dot}`}
                                aria-hidden="true"
                              />
                              {styles.label}
                            </span>
                            <time
                              dateTime={alert.createdAt}
                              className="text-xs text-muted"
                            >
                              {formatAlertTime(alert.createdAt)}
                            </time>
                          </div>
                          <p className="mt-2 text-sm font-medium text-ink">
                            {alert.message}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold text-ink">Entries</h3>
                <div className="mt-2 overflow-x-auto rounded-lg border border-border">
                  <table className="min-w-full divide-y divide-border text-sm">
                    <thead className="bg-subtle text-left text-xs font-semibold uppercase tracking-wide text-muted">
                      <tr>
                        <th scope="col" className="px-3 py-2">
                          Service
                        </th>
                        <th scope="col" className="px-3 py-2 text-right">
                          Amount
                        </th>
                        <th scope="col" className="px-3 py-2 text-right">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {entries.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-3 py-5 text-center text-sm text-muted"
                          >
                            No entries yet
                          </td>
                        </tr>
                      ) : (
                        entries.map((entry) => (
                          <tr key={entry.id}>
                            <td className="whitespace-nowrap px-3 py-2 font-medium text-ink">
                              {entry.service}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-ink">
                              {formatCurrency(entry.amount)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Remove ${entry.service} entry of ${formatCurrency(entry.amount)}`}
                                onClick={() => handleRemoveEntry(entry.id)}
                              >
                                Remove
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Spend by service
                </h3>

                {chartData.length === 0 ? (
                  <div className="mt-2 flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-page px-4 text-center">
                    <p className="text-sm font-medium text-ink/80">
                      No entries yet
                    </p>
                    <p className="mt-1 text-xs text-ink/80">
                      Add an entry to see spend by service.
                    </p>
                  </div>
                ) : (
                  <div className="mt-2 grid items-center gap-4 sm:grid-cols-2">
                    <div
                      className="relative h-56 w-full"
                      role="img"
                      aria-label={`Donut chart of spend by service. Total ${formatCurrency(spent)}.`}
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={chartData}
                            dataKey="total"
                            nameKey="name"
                            innerRadius={54}
                            outerRadius={82}
                            paddingAngle={2}
                            stroke="none"
                          >
                            {chartData.map((entry, index) => (
                              <Cell
                                key={entry.name}
                                fill={getChartColor(index)}
                              />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value, name) => [
                              formatCurrency(value),
                              name,
                            ]}
                            contentStyle={TOOLTIP_STYLE}
                            labelStyle={TOOLTIP_LABEL_STYLE}
                            itemStyle={TOOLTIP_ITEM_STYLE}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-xs text-muted">Total</span>
                        <span className="text-sm font-bold tabular-nums text-ink">
                          {formatCurrency(spent)}
                        </span>
                      </div>
                    </div>

                    <ul className="space-y-2 text-sm">
                      {chartData.map((entry, index) => (
                        <li
                          key={entry.name}
                          className="flex items-center justify-between gap-3"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: getChartColor(index),
                              }}
                              aria-hidden="true"
                            />
                            <span className="truncate font-medium text-ink">
                              {entry.name}
                            </span>
                          </span>
                          <span className="shrink-0 tabular-nums text-muted">
                            {formatCurrency(entry.total)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>

          <p className="mt-8 border-t border-border pt-4 text-center text-xs text-muted">
            Same rules as the real app: warning at 80%, critical at 100%, never
            duplicated.
          </p>
        </div>
      </div>
    </section>
  );
};

export default Playground;
