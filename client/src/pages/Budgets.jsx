import { useEffect, useState } from "react";

import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import {
  MONTH_NAMES,
  formatCurrency,
  formatMonthYear,
} from "../services/format";
import { notifyAlertsChanged } from "../utils/alertEvents";
import Button from "../components/Button";
import Input from "../components/Input";
import Select from "../components/Select";
import Modal from "../components/Modal";
import Loader from "../components/Loader";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";

// Visual settings for each status returned by GET /api/budgets/status.
const STATUS_STYLES = {
  green: {
    label: "On track",
    bar: "bg-brand",
    track: "bg-border",
    badge: "border-brand bg-tint text-brand-text",
    text: "text-brand-text",
  },
  yellow: {
    label: "Warning",
    bar: "bg-warning",
    track: "bg-border",
    badge: "border-warning bg-warning-bg text-warning",
    text: "text-warning",
  },
  red: {
    label: "Over budget",
    bar: "bg-danger",
    track: "bg-border",
    badge: "border-danger bg-danger-bg text-danger",
    text: "text-danger",
  },
};

// The API accepts budget years from 2000 to 2100; offer exactly that range.
const MIN_BUDGET_YEAR = 2000;
const MAX_BUDGET_YEAR = 2100;
const YEAR_OPTIONS = Array.from(
  { length: MAX_BUDGET_YEAR - MIN_BUDGET_YEAR + 1 },
  (_, index) => MIN_BUDGET_YEAR + index
);

// A brand new budget defaults to the current UTC month/year with no limit yet.
const getEmptyForm = () => {
  const now = new Date();

  return {
    team: "",
    service: "", // "" = team-wide (all services); sent to the API as null
    month: String(now.getUTCMonth() + 1),
    year: String(now.getUTCFullYear()),
    monthlyLimit: "",
  };
};

/**
 * Client-side validation that mirrors the backend's budget rules.
 * Returns { field: message }; an empty object means the form is valid.
 */
const validateBudgetForm = (form) => {
  const errors = {};

  if (!form.team) {
    errors.team = "Team is required";
  }

  if (
    form.monthlyLimit === "" ||
    form.monthlyLimit === null ||
    form.monthlyLimit === undefined
  ) {
    errors.monthlyLimit = "Monthly limit is required";
  } else if (Number.isNaN(Number(form.monthlyLimit))) {
    errors.monthlyLimit = "Monthly limit must be a number";
  } else if (Number(form.monthlyLimit) < 0.01) {
    errors.monthlyLimit = "Monthly limit must be at least 0.01";
  }

  if (!form.month) {
    errors.month = "Month is required";
  }

  if (!form.year) {
    errors.year = "Year is required";
  } else if (Number(form.year) < MIN_BUDGET_YEAR || Number(form.year) > MAX_BUDGET_YEAR) {
    errors.year = `Year must be between ${MIN_BUDGET_YEAR} and ${MAX_BUDGET_YEAR}`;
  }

  return errors;
};

const Budgets = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === "admin";

  // ---- Reference data for the dropdowns ----
  const [teams, setTeams] = useState([]);
  const [services, setServices] = useState([]);

  // ---- Budget list (with spent / remaining / percentUsed / status) ----
  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // ---- Add / Edit modal ----
  const [formOpen, setFormOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState(null); // null = adding
  const [form, setForm] = useState(getEmptyForm());
  const [formErrors, setFormErrors] = useState({});
  const [formServerError, setFormServerError] = useState(null);
  const [saving, setSaving] = useState(false);

  // ---- Delete confirmation modal ----
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  // Load teams and services once (for the admin form's dropdowns).
  useEffect(() => {
    if (!isAdmin) return undefined;

    let cancelled = false;

    const loadReferenceData = async () => {
      try {
        const [teamsRes, servicesRes] = await Promise.all([
          api.get("/teams"),
          api.get("/services"),
        ]);
        if (cancelled) return;
        setTeams(teamsRes.data.data);
        setServices(servicesRes.data.data);
      } catch (err) {
        if (!cancelled) {
          showToast(
            getErrorMessage(err, "Could not load teams and services."),
            "error"
          );
        }
      }
    };

    loadReferenceData();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, showToast]);

  // Load budget status whenever the reload key changes.
  useEffect(() => {
    let cancelled = false;

    const loadBudgets = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await api.get("/budgets/status");
        if (cancelled) return;
        // Shape: { success, count, data: [{ ...budget, spent, remaining, percentUsed, status }] }
        setBudgets(response.data.data);
      } catch (err) {
        if (cancelled) return;
        setError(getErrorMessage(err, "Could not load budgets."));
        setBudgets([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadBudgets();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // ---------- Add / Edit handlers ----------

  const openAddModal = () => {
    setEditingBudget(null);
    setForm(getEmptyForm());
    setFormErrors({});
    setFormServerError(null);
    setFormOpen(true);
  };

  const openEditModal = (budget) => {
    setEditingBudget(budget);
    setForm({
      team: budget.team?._id || "",
      service: budget.service?._id || "",
      month: String(budget.month),
      year: String(budget.year),
      monthlyLimit: String(budget.monthlyLimit),
    });
    setFormErrors({});
    setFormServerError(null);
    setFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormOpen(false);
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    setFormErrors((previous) => ({ ...previous, [name]: undefined }));
    setFormServerError(null);
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    setFormServerError(null);

    // 1. Validate on the client first.
    const errors = validateBudgetForm(form);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    // 2. Build the payload. An empty service means "team-wide", stored as null.
    const payload = {
      team: form.team,
      service: form.service || null,
      month: Number(form.month),
      year: Number(form.year),
      monthlyLimit: Number(form.monthlyLimit),
    };

    // 3. Create or update.
    setSaving(true);
    try {
      if (editingBudget) {
        await api.put(`/budgets/${editingBudget._id}`, payload);
        showToast("Budget updated", "success");
      } else {
        await api.post("/budgets", payload);
        showToast("Budget created", "success");
      }
      setFormOpen(false);
      // Creating or editing a budget can create/update/remove alerts.
      notifyAlertsChanged();
      setReloadKey((key) => key + 1);
    } catch (err) {
      // A 409 here is a duplicate budget; the backend sends a readable message
      // such as "A team-wide budget for this team already exists for January 2026".
      setFormServerError({
        message: getErrorMessage(err, "Could not save the budget."),
        errors: err.response?.data?.errors,
      });
    } finally {
      setSaving(false);
    }
  };

  // ---------- Delete handlers ----------

  const openDeleteModal = (budget) => {
    setDeleteTarget(budget);
    setDeleteError(null);
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteTarget(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    setDeleteError(null);
    try {
      await api.delete(`/budgets/${deleteTarget._id}`);
      showToast("Budget deleted", "success");
      setDeleteTarget(null);
      // Deleting a budget also removes its alerts.
      notifyAlertsChanged();
      setReloadKey((key) => key + 1);
    } catch (err) {
      setDeleteError(getErrorMessage(err, "Could not delete the budget."));
    } finally {
      setDeleting(false);
    }
  };

  // Small counts for the header summary.
  const warningCount = budgets.filter((budget) => budget.status === "yellow").length;
  const overCount = budgets.filter((budget) => budget.status === "red").length;

  // ---------- Render ----------

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Budgets</h1>
          <p className="mt-1 text-sm text-muted">
            Track monthly limits per team or service. You&apos;ll get an alert at 80% and 100%.
          </p>
        </div>
        {isAdmin && <Button onClick={openAddModal}>+ Add budget</Button>}
      </div>

      {/* Loading state */}
      {loading ? (
        <div className="rounded-xl border border-border bg-surface shadow-sm">
          <Loader label="Loading budgets..." />
        </div>
      ) : error ? (
        /* Error state */
        <div className="rounded-xl border border-border bg-surface p-6 shadow-sm">
          <ErrorMessage message={error} />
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
      ) : budgets.length === 0 ? (
        /* Empty state */
        <EmptyState
          title="No budgets yet"
          message={
            isAdmin
              ? "Create a monthly budget for a team (or a single service) to start monitoring spend."
              : "An admin hasn't set up any budgets yet. Check back soon."
          }
          action={
            isAdmin ? (
              <Button size="sm" onClick={openAddModal}>
                + Add budget
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          {/* Small summary line */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <span>
              <span className="font-semibold text-ink">{budgets.length}</span>{" "}
              {budgets.length === 1 ? "budget" : "budgets"}
            </span>
            {warningCount > 0 && (
              <span className="text-warning">
                <span className="font-semibold">{warningCount}</span> at warning level
              </span>
            )}
            {overCount > 0 && (
              <span className="text-danger">
                <span className="font-semibold">{overCount}</span> over budget
              </span>
            )}
          </div>

          {/* Budget cards */}
          <div className="grid gap-4 md:grid-cols-2">
            {budgets.map((budget) => {
              const styles = STATUS_STYLES[budget.status] || STATUS_STYLES.green;
              // Cap the bar at 100% so an overspent budget doesn't overflow the track.
              const barWidth = Math.min(Math.max(budget.percentUsed, 0), 100);
              const remaining = Number(budget.remaining) || 0;

              return (
                <article
                  key={budget._id}
                  className="flex flex-col rounded-xl border border-border bg-surface p-5 shadow-sm"
                >
                  {/* Card header: scope + status badge */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold text-ink">
                        {budget.team?.name || "Unknown team"}
                      </h2>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-muted">
                        {budget.service ? (
                          <>
                            <span className="font-medium text-ink">
                              {budget.service.name}
                            </span>
                            {budget.service.provider && (
                              <span className="rounded-full bg-page px-2 py-0.5 text-xs font-medium text-muted">
                                {budget.service.provider}
                              </span>
                            )}
                          </>
                        ) : (
                          <span>All services</span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{formatMonthYear(budget.month, budget.year)}</span>
                      </p>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles.badge}`}
                    >
                      {styles.label}
                    </span>
                  </div>

                  {/* Spent vs limit + percentage */}
                  <div className="mt-5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm text-muted">
                        <span className="text-lg font-bold text-ink">
                          {formatCurrency(budget.spent)}
                        </span>{" "}
                        of {formatCurrency(budget.monthlyLimit)}
                      </p>
                      <span className={`text-sm font-semibold ${styles.text}`}>
                        {budget.percentUsed}%
                      </span>
                    </div>

                    {/* Progress bar colour-coded by status */}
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
                  </div>

                  {/* Spent / Remaining / Limit figures */}
                  <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-muted">Spent</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                        {formatCurrency(budget.spent)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-muted">Limit</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                        {formatCurrency(budget.monthlyLimit)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-muted">
                        {remaining < 0 ? "Over by" : "Remaining"}
                      </dt>
                      <dd
                        className={`mt-0.5 font-semibold tabular-nums ${
                          remaining < 0 ? "text-danger" : "text-ink"
                        }`}
                      >
                        {formatCurrency(Math.abs(remaining))}
                      </dd>
                    </div>
                  </dl>

                  {/* Admin actions */}
                  {isAdmin && (
                    <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditModal(budget)}
                      >
                        Edit
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => openDeleteModal(budget)}>
                        Delete
                      </Button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* ---------- Add / Edit modal (admins only) ---------- */}
      <Modal
        open={formOpen}
        onClose={closeFormModal}
        title={editingBudget ? "Edit budget" : "Add budget"}
        footer={
          <>
            <Button variant="secondary" onClick={closeFormModal} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="budget-form" loading={saving} disabled={saving}>
              {editingBudget ? "Save changes" : "Add budget"}
            </Button>
          </>
        }
      >
        <form id="budget-form" onSubmit={handleFormSubmit} noValidate className="space-y-4">
          {/* Server errors, including the friendly 409 duplicate message */}
          <ErrorMessage message={formServerError?.message} errors={formServerError?.errors} />

          <Select
            id="budget-team"
            name="team"
            label="Team"
            value={form.team}
            onChange={handleFormChange}
            error={formErrors.team}
          >
            <option value="">Select a team</option>
            {teams.map((team) => (
              <option key={team._id} value={team._id}>
                {team.name}
              </option>
            ))}
          </Select>

          <Select
            id="budget-service"
            name="service"
            label="Service (optional)"
            hint="Leave as 'All services' for a team-wide budget."
            value={form.service}
            onChange={handleFormChange}
            error={formErrors.service}
          >
            <option value="">All services (team-wide)</option>
            {services.map((service) => (
              <option key={service._id} value={service._id}>
                {service.name} ({service.provider})
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-2 gap-4">
            <Select
              id="budget-month"
              name="month"
              label="Month"
              value={form.month}
              onChange={handleFormChange}
              error={formErrors.month}
            >
              {MONTH_NAMES.map((name, index) => (
                <option key={name} value={String(index + 1)}>
                  {name}
                </option>
              ))}
            </Select>

            <Select
              id="budget-year"
              name="year"
              label="Year"
              value={form.year}
              onChange={handleFormChange}
              error={formErrors.year}
            >
              {YEAR_OPTIONS.map((year) => (
                <option key={year} value={String(year)}>
                  {year}
                </option>
              ))}
            </Select>
          </div>

          <Input
            id="budget-limit"
            name="monthlyLimit"
            type="number"
            step="0.01"
            min="0.01"
            label="Monthly limit (USD)"
            placeholder="1000.00"
            value={form.monthlyLimit}
            onChange={handleFormChange}
            error={formErrors.monthlyLimit}
          />
        </form>
      </Modal>

      {/* ---------- Delete confirmation modal ---------- */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={closeDeleteModal}
        title="Delete budget"
        footer={
          <>
            <Button variant="secondary" onClick={closeDeleteModal} disabled={deleting}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmDelete}
              loading={deleting}
              disabled={deleting}
            >
              Delete budget
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <div className="space-y-4">
            <ErrorMessage message={deleteError} />
            <p className="text-sm text-muted">
              Are you sure you want to delete this budget? Its alerts will also be removed.
              This cannot be undone.
            </p>
            <dl className="space-y-1 rounded-lg bg-page p-4 text-sm text-ink">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Team</dt>
                <dd className="font-medium">{deleteTarget.team?.name || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Service</dt>
                <dd className="font-medium">
                  {deleteTarget.service?.name || "All services"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Period</dt>
                <dd className="font-medium">
                  {formatMonthYear(deleteTarget.month, deleteTarget.year)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Monthly limit</dt>
                <dd className="font-medium">{formatCurrency(deleteTarget.monthlyLimit)}</dd>
              </div>
            </dl>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Budgets;
