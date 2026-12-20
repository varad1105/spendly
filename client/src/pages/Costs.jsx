import { useEffect, useState } from "react";

import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import { formatCurrency, formatDate, toDateInputValue } from "../services/format";
import { buildSampleEntries } from "../utils/sampleCosts";
import { notifyAlertsChanged } from "../utils/alertEvents";
import { CURRENCIES, DEFAULT_CURRENCY } from "../utils/currencies";
import Button from "../components/Button";
import Input from "../components/Input";
import Select from "../components/Select";
import Modal from "../components/Modal";
import Loader from "../components/Loader";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";

const PAGE_SIZE = 10;

const EMPTY_FILTERS = { team: "", service: "", provider: "", from: "", to: "" };

// Matches the provider enum on the server's Service model.
const PROVIDERS = ["AWS", "Azure", "GCP", "Other"];

// Sort options accepted by GET /api/costs (whitelisted in costValidator.js).
const DEFAULT_SORT = "-date";
const SORT_OPTIONS = [
  { value: "-date", label: "Newest first" },
  { value: "date", label: "Oldest first" },
  { value: "-amount", label: "Highest amount" },
  { value: "amount", label: "Lowest amount" },
  { value: "-createdAt", label: "Recently added" },
  { value: "createdAt", label: "Oldest added" },
];

// Default values for a brand new entry: today's date (UTC), USD, empty fields.
const getEmptyForm = () => ({
  team: "",
  service: "",
  amount: "",
  currency: DEFAULT_CURRENCY,
  date: toDateInputValue(new Date()),
  notes: "",
});

/**
 * Client-side validation that mirrors the backend rules for a cost entry.
 * Returns { field: message }; an empty object means the form is valid.
 */
const validateCostForm = (form) => {
  const errors = {};

  if (!form.team) {
    errors.team = "Team is required";
  }

  if (!form.service) {
    errors.service = "Service is required";
  }

  if (form.amount === "" || form.amount === null || form.amount === undefined) {
    errors.amount = "Amount is required";
  } else if (Number.isNaN(Number(form.amount))) {
    errors.amount = "Amount must be a number";
  } else if (Number(form.amount) < 0.01) {
    errors.amount = "Amount must be at least 0.01";
  }

  if (!form.date) {
    errors.date = "Date is required";
  }

  if (!form.currency) {
    errors.currency = "Currency is required";
  } else if (!CURRENCIES.some((currency) => currency.code === form.currency)) {
    errors.currency = "Choose a supported currency";
  }

  if (form.notes.length > 300) {
    errors.notes = "Notes cannot exceed 300 characters";
  }

  return errors;
};

const Costs = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === "admin";

  // ---- Reference data for the dropdowns (teams + services) ----
  const [teams, setTeams] = useState([]);
  const [services, setServices] = useState([]);
  const [referenceLoading, setReferenceLoading] = useState(true);

  // ---- List state ----
  const [costs, setCosts] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // ---- Filters: `filters` is the form being edited, `appliedFilters` is what
  //      was last submitted with "Apply filters" (and is what we fetch with). ----
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [sortBy, setSortBy] = useState(DEFAULT_SORT);
  const [filterError, setFilterError] = useState(null);

  // ---- Add / Edit modal ----
  const [formOpen, setFormOpen] = useState(false);
  const [editingCost, setEditingCost] = useState(null); // null = adding, cost = editing
  const [form, setForm] = useState(getEmptyForm());
  const [formErrors, setFormErrors] = useState({});
  const [formServerError, setFormServerError] = useState(null);
  const [saving, setSaving] = useState(false);

  // ---- Delete confirmation modal ----
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  // ---- Admin-only "Add sample entries" shortcut ----
  const [sampleProgress, setSampleProgress] = useState(null); // { current, total }
  const [sampleError, setSampleError] = useState(null);

  // Bumping this number re-runs the effects below (used after any change
  // and by the Retry buttons).
  const [reloadKey, setReloadKey] = useState(0);

  // Load teams and services once for the dropdowns.
  useEffect(() => {
    let cancelled = false;

    const loadReferenceData = async () => {
      setReferenceLoading(true);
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
          setError(getErrorMessage(err, "Could not load teams and services."));
        }
      } finally {
        if (!cancelled) setReferenceLoading(false);
      }
    };

    loadReferenceData();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Load the current page of cost entries whenever the applied filters,
  // sort order or page change.
  useEffect(() => {
    let cancelled = false;
    let reloadingForPage = false;

    const loadCosts = async () => {
      setLoading(true);
      setError(null);

      try {
        // Only send filters that have a value; the backend ignores the rest.
        const params = { page, limit: PAGE_SIZE, sort: sortBy };
        Object.entries(appliedFilters).forEach(([key, value]) => {
          if (value) params[key] = value;
        });

        const response = await api.get("/costs", { params });
        if (cancelled) return;

        // Shape: { success, data, total, page, pages }
        const { data, total: responseTotal, pages: responsePages } = response.data;
        const lastPage = Math.max(responsePages || 0, 1);

        // Editing/deleting rows can shrink the result set so the current page
        // no longer exists (e.g. page 2 of 1). Jump to the last valid page
        // instead of rendering an empty page with broken pagination text.
        if (page > lastPage) {
          reloadingForPage = true;
          setPage(lastPage);
          return;
        }

        setCosts(data);
        setTotal(responseTotal);
        setPages(responsePages);
      } catch (err) {
        if (cancelled) return;
        setError(getErrorMessage(err, "Could not load cost entries."));
        setCosts([]);
        setTotal(0);
        setPages(0);
      } finally {
        // Keep the loader visible while we re-fetch the clamped page.
        if (!cancelled && !reloadingForPage) setLoading(false);
      }
    };

    loadCosts();

    // Cleanup: if filters/page change before this request finishes, ignore its result.
    return () => {
      cancelled = true;
    };
  }, [appliedFilters, page, sortBy, reloadKey]);

  // Members can only edit/delete their own entries; admins can change any entry.
  const canModify = (cost) => {
    return user?.role === "admin" || cost.createdBy?._id === user?._id;
  };

  // ---------- Filter handlers ----------

  const handleFilterChange = (event) => {
    const { name, value } = event.target;
    setFilters((previous) => ({ ...previous, [name]: value }));
  };

  const handleApplyFilters = (event) => {
    event.preventDefault();

    // "YYYY-MM-DD" strings can be compared directly.
    if (filters.from && filters.to && filters.from > filters.to) {
      setFilterError("'From' date must be on or before 'To' date.");
      return;
    }

    setFilterError(null);
    setPage(1); // a new filter always starts at the first page
    setAppliedFilters({ ...filters });
  };

  const handleClearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setSortBy(DEFAULT_SORT);
    setFilterError(null);
    setPage(1);
  };

  const hasDraftFilters =
    Object.values(filters).some(Boolean) || sortBy !== DEFAULT_SORT;
  const hasAppliedFilters = Object.values(appliedFilters).some(Boolean);

  // ---------- Add / Edit handlers ----------

  const openAddModal = () => {
    setEditingCost(null);
    setForm(getEmptyForm());
    setFormErrors({});
    setFormServerError(null);
    setFormOpen(true);
  };

  const openEditModal = (cost) => {
    setEditingCost(cost);
    setForm({
      team: cost.team?._id || "",
      service: cost.service?._id || "",
      amount: String(cost.amount),
      currency: cost.currency || DEFAULT_CURRENCY,
      date: toDateInputValue(cost.date),
      notes: cost.notes || "",
    });
    setFormErrors({});
    setFormServerError(null);
    setFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return; // don't close while the request is in flight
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
    const errors = validateCostForm(form);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    // 2. Build the payload the API expects. createdBy is set by the backend
    //    from the logged-in user, never from the client.
    const payload = {
      team: form.team,
      service: form.service,
      amount: Number(form.amount),
      currency: form.currency,
      date: form.date,
      notes: form.notes.trim(),
    };

    // 3. Create or update.
    setSaving(true);
    try {
      if (editingCost) {
        await api.put(`/costs/${editingCost._id}`, payload);
        showToast("Cost entry updated", "success");
      } else {
        await api.post("/costs", payload);
        showToast("Cost entry added", "success");
      }
      setFormOpen(false);
      // Adding/editing a cost can create or clear budget alerts.
      notifyAlertsChanged();
      setReloadKey((key) => key + 1);
    } catch (err) {
      // e.g. 404 "Team not found" if the team was deleted in the meantime,
      // or 400 with field errors from Joi.
      setFormServerError({
        message: getErrorMessage(err, "Could not save the cost entry."),
        errors: err.response?.data?.errors,
      });
    } finally {
      setSaving(false);
    }
  };

  // ---------- Delete handlers ----------

  const openDeleteModal = (cost) => {
    setDeleteTarget(cost);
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
      await api.delete(`/costs/${deleteTarget._id}`);
      showToast("Cost entry deleted", "success");
      setDeleteTarget(null);
      // Removing spend can clear alerts that are no longer justified.
      notifyAlertsChanged();

      // If we just removed the only row on a page after page 1, step back one
      // page (which triggers a reload); otherwise reload the current page.
      if (costs.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        setReloadKey((key) => key + 1);
      }
    } catch (err) {
      setDeleteError(getErrorMessage(err, "Could not delete the cost entry."));
    } finally {
      setDeleting(false);
    }
  };

  // ---------- Admin sample entries ----------

  const addingSamples = sampleProgress !== null;

  const handleAddSampleEntries = async () => {
    setSampleError(null);

    const { entries, error: setupError } = buildSampleEntries(
      teams[0],
      services
    );

    if (setupError) {
      setSampleError(setupError);
      showToast(setupError, "error");
      return;
    }

    const total = entries.length;
    let completed = 0;

    try {
      // Post one after another (not in parallel) through the existing
      // POST /api/costs endpoint; createdBy is set by the backend.
      for (const payload of entries) {
        setSampleProgress({ current: completed + 1, total });
        await api.post("/costs", payload);
        completed += 1;
      }
      showToast(`Added ${total} sample cost entries`, "success");
    } catch (err) {
      const reason = getErrorMessage(err, "Could not add sample entries.");
      const message =
        completed > 0
          ? `Added ${completed} of ${total} sample entries before an error: ${reason}`
          : reason;
      setSampleError(message);
      showToast(message, "error");
    } finally {
      setSampleProgress(null);
      setPage(1);
      // Sample entries may have created alerts.
      if (completed > 0) notifyAlertsChanged();
      // Refresh even after a partial failure so any entries already created show.
      setReloadKey((key) => key + 1);
    }
  };

  // ---------- Render ----------

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Cost Entries</h1>
          <p className="mt-1 text-sm text-muted">
            Log monthly cloud spend per team and service.
          </p>
        </div>
        <Button onClick={openAddModal}>+ Add cost entry</Button>
      </div>

      {/* Filter bar */}
      <form
        onSubmit={handleApplyFilters}
        className="rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Select
            id="filter-team"
            name="team"
            label="Team"
            value={filters.team}
            onChange={handleFilterChange}
          >
            <option value="">All teams</option>
            {teams.map((team) => (
              <option key={team._id} value={team._id}>
                {team.name}
              </option>
            ))}
          </Select>

          <Select
            id="filter-service"
            name="service"
            label="Service"
            value={filters.service}
            onChange={handleFilterChange}
          >
            <option value="">All services</option>
            {services.map((service) => (
              <option key={service._id} value={service._id}>
                {service.name} ({service.provider})
              </option>
            ))}
          </Select>

          <Select
            id="filter-provider"
            name="provider"
            label="Provider"
            value={filters.provider}
            onChange={handleFilterChange}
          >
            <option value="">All providers</option>
            {PROVIDERS.map((provider) => (
              <option key={provider} value={provider}>
                {provider}
              </option>
            ))}
          </Select>

          <Input
            id="filter-from"
            name="from"
            type="date"
            label="From"
            value={filters.from}
            onChange={handleFilterChange}
          />

          <Input
            id="filter-to"
            name="to"
            type="date"
            label="To"
            value={filters.to}
            onChange={handleFilterChange}
          />

          <Select
            id="filter-sort"
            name="sort"
            label="Sort by"
            value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value);
              setPage(1);
            }}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>

        {filterError && (
          <div className="mt-4">
            <ErrorMessage message={filterError} onDismiss={() => setFilterError(null)} />
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm">
            Apply filters
          </Button>
          {hasDraftFilters && (
            <Button type="button" variant="secondary" size="sm" onClick={handleClearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      </form>

      {/* Admin sample-entry errors stay visible after the list refreshes */}
      {sampleError && (
        <ErrorMessage
          message={sampleError}
          onDismiss={() => setSampleError(null)}
        />
      )}

      {/* Table card */}
      <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-subtle text-left text-xs font-semibold uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-4 py-3">Date</th>
                <th scope="col" className="px-4 py-3">Team</th>
                <th scope="col" className="px-4 py-3">Service</th>
                <th scope="col" className="px-4 py-3 text-right">Amount</th>
                <th scope="col" className="px-4 py-3">Notes</th>
                <th scope="col" className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={6}>
                    <Loader label="Loading cost entries..." />
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6">
                    <ErrorMessage message={error} />
                    <div className="mt-3 text-center">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setReloadKey((key) => key + 1)}
                      >
                        Retry
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : costs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6">
                    <EmptyState
                      title="No cost entries found"
                      message={
                        hasAppliedFilters
                          ? "No entries match the selected filters. Try widening or clearing them."
                          : "Log your first cloud cost to start tracking spend against your budgets."
                      }
                      action={
                        hasAppliedFilters ? (
                          <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                            Clear filters
                          </Button>
                        ) : (
                          <div className="flex flex-col items-center gap-3">
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              <Button size="sm" onClick={openAddModal}>
                                + Add cost entry
                              </Button>
                              {isAdmin && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  loading={addingSamples}
                                  disabled={addingSamples || referenceLoading}
                                  title={
                                    referenceLoading
                                      ? "Loading teams and services..."
                                      : undefined
                                  }
                                  onClick={handleAddSampleEntries}
                                >
                                  {addingSamples
                                    ? `Adding sample entries... (${sampleProgress.current}/${sampleProgress.total})`
                                    : "Add sample entries"}
                                </Button>
                              )}
                            </div>
                            {addingSamples && (
                              <p
                                role="status"
                                aria-live="polite"
                                className="text-xs text-ink/80"
                              >
                                Posting sample entry {sampleProgress.current} of{" "}
                                {sampleProgress.total}...
                              </p>
                            )}
                          </div>
                        )
                      }
                    />
                  </td>
                </tr>
              ) : (
                costs.map((cost) => (
                  <tr key={cost._id} className="hover:bg-subtle">
                    <td className="whitespace-nowrap px-4 py-3 text-muted">
                      {formatDate(cost.date)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                      {cost.team?.name || "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="font-medium text-ink">
                        {cost.service?.name || "—"}
                      </span>
                      {cost.service?.provider && (
                        <span className="ml-2 rounded-full bg-page px-2 py-0.5 text-xs font-medium text-muted">
                          {cost.service.provider}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-ink">
                      {formatCurrency(cost.amount, cost.currency)}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {cost.notes ? (
                        <span className="block max-w-xs truncate" title={cost.notes}>
                          {cost.notes}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {canModify(cost) ? (
                        <div className="flex justify-end gap-2">
                          <Button variant="secondary" size="sm" onClick={() => openEditModal(cost)}>
                            Edit
                          </Button>
                          <Button variant="danger" size="sm" onClick={() => openDeleteModal(cost)}>
                            Delete
                          </Button>
                        </div>
                      ) : (
                        <span
                          className="text-xs text-muted"
                          title="Only the creator or an admin can edit this entry"
                        >
                          View only
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && !error && total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-muted sm:flex-row">
            <p>
              Showing{" "}
              <span className="font-medium text-ink">{(page - 1) * PAGE_SIZE + 1}</span>–
              <span className="font-medium text-ink">
                {Math.min(page * PAGE_SIZE, total)}
              </span>{" "}
              of <span className="font-medium text-ink">{total}</span> entries
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
              >
                Previous
              </Button>
              <span className="px-1 text-xs text-muted">
                Page {page} of {Math.max(pages, 1)}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((current) => Math.min(pages, current + 1))}
                disabled={page >= pages}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ---------- Add / Edit modal ---------- */}
      <Modal
        open={formOpen}
        onClose={closeFormModal}
        title={editingCost ? "Edit cost entry" : "Add cost entry"}
        footer={
          <>
            <Button variant="secondary" onClick={closeFormModal} disabled={saving}>
              Cancel
            </Button>
            {/* type="submit" + form="cost-form" submits the form rendered below */}
            <Button type="submit" form="cost-form" loading={saving} disabled={saving}>
              {editingCost ? "Save changes" : "Add entry"}
            </Button>
          </>
        }
      >
        <form id="cost-form" onSubmit={handleFormSubmit} noValidate className="space-y-4">
          <ErrorMessage message={formServerError?.message} errors={formServerError?.errors} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              id="cost-team"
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
              id="cost-service"
              name="service"
              label="Service"
              value={form.service}
              onChange={handleFormChange}
              error={formErrors.service}
            >
              <option value="">Select a service</option>
              {services.map((service) => (
                <option key={service._id} value={service._id}>
                  {service.name} ({service.provider})
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="cost-amount"
              name="amount"
              type="number"
              step="0.01"
              min="0.01"
              label="Amount"
              placeholder="0.00"
              value={form.amount}
              onChange={handleFormChange}
              error={formErrors.amount}
            />

            <Select
              id="cost-currency"
              name="currency"
              label="Currency"
              hint="Budgets and dashboards use USD equivalents."
              value={form.currency}
              onChange={handleFormChange}
              error={formErrors.currency}
            >
              {CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.label}
                </option>
              ))}
            </Select>
          </div>

          <Input
            id="cost-date"
            name="date"
            type="date"
            label="Date"
            value={form.date}
            onChange={handleFormChange}
            error={formErrors.date}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="cost-notes"
              className="flex items-center justify-between text-sm font-medium text-ink"
            >
              <span>Notes</span>
              <span className="text-xs font-normal text-muted">
                {form.notes.length}/300
              </span>
            </label>
            <textarea
              id="cost-notes"
              name="notes"
              rows={3}
              maxLength={300}
              placeholder="Optional note (e.g. invoice number, reason for spike)"
              value={form.notes}
              onChange={handleFormChange}
              className={`block w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink shadow-sm placeholder:text-muted transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                formErrors.notes
                  ? "border-danger focus:border-danger"
                  : "border-border focus:border-accent"
              }`}
            />
            {formErrors.notes && (
              <p className="text-sm text-danger">{formErrors.notes}</p>
            )}
          </div>
        </form>
      </Modal>

      {/* ---------- Delete confirmation modal ---------- */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={closeDeleteModal}
        title="Delete cost entry"
        footer={
          <>
            <Button variant="secondary" onClick={closeDeleteModal} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmDelete} loading={deleting} disabled={deleting}>
              Delete entry
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <div className="space-y-4">
            <ErrorMessage message={deleteError} />
            <p className="text-sm text-muted">
              Are you sure you want to delete this cost entry? This cannot be undone, and the
              affected budgets will be re-checked.
            </p>
            <dl className="space-y-1 rounded-lg bg-page p-4 text-sm text-ink">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Team</dt>
                <dd className="font-medium">{deleteTarget.team?.name || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Service</dt>
                <dd className="font-medium">
                  {deleteTarget.service?.name}
                  {deleteTarget.service?.provider ? ` (${deleteTarget.service.provider})` : ""}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Amount</dt>
                <dd className="font-medium">
                  {formatCurrency(deleteTarget.amount, deleteTarget.currency)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Date</dt>
                <dd className="font-medium">{formatDate(deleteTarget.date)}</dd>
              </div>
            </dl>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Costs;
