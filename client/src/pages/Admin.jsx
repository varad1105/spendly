import { useEffect, useState } from "react";

import api, { getErrorMessage } from "../services/api";
import { useToast } from "../components/Toast";
import { formatDate } from "../services/format";
import Button from "../components/Button";
import Input from "../components/Input";
import Select from "../components/Select";
import Modal from "../components/Modal";
import Loader from "../components/Loader";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";

// Keep these lists in sync with the enums in server/models/Service.js.
const PROVIDERS = ["AWS", "Azure", "GCP", "Other"];
const CATEGORIES = ["compute", "storage", "database", "network", "other"];

const CATEGORY_LABELS = {
  compute: "Compute",
  storage: "Storage",
  database: "Database",
  network: "Network",
  other: "Other",
};

// Badge colours for each provider so the list is easy to scan.
const PROVIDER_STYLES = {
  AWS: "border-brand bg-tint text-brand-text",
  Azure: "border-accent bg-page text-ink",
  GCP: "border-border bg-page text-ink",
  Other: "border-border bg-surface text-muted",
};

const EMPTY_TEAM_FORM = { name: "", description: "" };
const EMPTY_SERVICE_FORM = { name: "", provider: "", category: "" };

/**
 * Client-side validation for the team form.
 * Returns { field: message }; an empty object means the form is valid.
 */
const validateTeamForm = (form) => {
  const errors = {};
  const name = form.name.trim();

  if (!name) {
    errors.name = "Team name is required";
  } else if (name.length < 2) {
    errors.name = "Team name must be at least 2 characters";
  } else if (name.length > 100) {
    errors.name = "Team name must be at most 100 characters";
  }

  if (form.description.trim().length > 500) {
    errors.description = "Description cannot exceed 500 characters";
  }

  return errors;
};

/**
 * Client-side validation for the service form.
 */
const validateServiceForm = (form) => {
  const errors = {};
  const name = form.name.trim();

  if (!name) {
    errors.name = "Service name is required";
  } else if (name.length < 2) {
    errors.name = "Service name must be at least 2 characters";
  } else if (name.length > 100) {
    errors.name = "Service name must be at most 100 characters";
  }

  if (!form.provider) {
    errors.provider = "Provider is required";
  } else if (!PROVIDERS.includes(form.provider)) {
    errors.provider = "Choose a valid provider";
  }

  if (!form.category) {
    errors.category = "Category is required";
  } else if (!CATEGORIES.includes(form.category)) {
    errors.category = "Choose a valid category";
  }

  return errors;
};

const Admin = () => {
  const { showToast } = useToast();

  // ---- Active tab ----
  const [activeTab, setActiveTab] = useState("teams"); // "teams" | "services"

  // ---- Lists ----
  const [teams, setTeams] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // ---- Add / Edit modal (shared by both tabs) ----
  const [formOpen, setFormOpen] = useState(false);
  const [formType, setFormType] = useState("team"); // which entity the form is for
  const [editingItem, setEditingItem] = useState(null); // null = adding
  const [form, setForm] = useState(EMPTY_TEAM_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formServerError, setFormServerError] = useState(null);
  const [saving, setSaving] = useState(false);

  // ---- Delete confirmation modal ----
  const [deleteTarget, setDeleteTarget] = useState(null); // { type, item }
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  // Load both lists in parallel. Reloading both after any change keeps the
  // tab counts and the other tab's list up to date.
  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      setLoading(true);
      setError(null);

      try {
        const [teamsRes, servicesRes] = await Promise.all([
          api.get("/teams"),
          api.get("/services"),
        ]);
        if (cancelled) return;

        // Shape: { success, count, data: [...] }
        setTeams(teamsRes.data.data);
        setServices(servicesRes.data.data);
      } catch (err) {
        if (cancelled) return;
        setError(getErrorMessage(err, "Could not load teams and services."));
        setTeams([]);
        setServices([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // ---------- Add / Edit handlers ----------

  const openAddModal = (type) => {
    setFormType(type);
    setEditingItem(null);
    setForm(type === "team" ? { ...EMPTY_TEAM_FORM } : { ...EMPTY_SERVICE_FORM });
    setFormErrors({});
    setFormServerError(null);
    setFormOpen(true);
  };

  const openEditModal = (type, item) => {
    setFormType(type);
    setEditingItem(item);
    setForm(
      type === "team"
        ? { name: item.name || "", description: item.description || "" }
        : {
            name: item.name || "",
            provider: item.provider || "",
            category: item.category || "",
          }
    );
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
    const isTeam = formType === "team";
    const errors = isTeam ? validateTeamForm(form) : validateServiceForm(form);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    // 2. Build the payload for the right endpoint.
    const basePath = isTeam ? "/teams" : "/services";
    const payload = isTeam
      ? { name: form.name.trim(), description: form.description.trim() }
      : { name: form.name.trim(), provider: form.provider, category: form.category };

    // 3. Create or update. A 409 (duplicate name / name+provider) comes back
    //    with a readable message that we show inside the modal.
    setSaving(true);
    try {
      if (editingItem) {
        await api.put(`${basePath}/${editingItem._id}`, payload);
        showToast(isTeam ? "Team updated" : "Service updated", "success");
      } else {
        await api.post(basePath, payload);
        showToast(isTeam ? "Team created" : "Service created", "success");
      }
      setFormOpen(false);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setFormServerError({
        message: getErrorMessage(err, "Could not save. Please try again."),
        errors: err.response?.data?.errors,
      });
    } finally {
      setSaving(false);
    }
  };

  // ---------- Delete handlers ----------

  const openDeleteModal = (type, item) => {
    setDeleteTarget({ type, item });
    setDeleteError(null);
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteTarget(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    const { type, item } = deleteTarget;
    const basePath = type === "team" ? "/teams" : "/services";

    setDeleting(true);
    setDeleteError(null);
    try {
      await api.delete(`${basePath}/${item._id}`);
      showToast(type === "team" ? "Team deleted" : "Service deleted", "success");
      setDeleteTarget(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      // 409: still referenced by cost entries. The server's message says so
      // ("Cannot delete this team because cost entries still reference it").
      // Keep the modal open so the admin can read it.
      setDeleteError(getErrorMessage(err, "Could not delete. Please try again."));
    } finally {
      setDeleting(false);
    }
  };

  // ---------- Render helpers ----------

  const isTeamTab = activeTab === "teams";
  const isTeamForm = formType === "team";
  const itemCount = isTeamTab ? teams.length : services.length;

  const tabs = [
    { id: "teams", label: "Teams", count: teams.length },
    { id: "services", label: "Services", count: services.length },
  ];

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-semibold text-ink">Admin</h1>
        <p className="mt-1 text-sm text-muted">
          Manage the teams that own cloud spend and the services you track costs for.
        </p>
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <nav className="-mb-px flex gap-6" role="tablist" aria-label="Admin sections">
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={[
                  "flex items-center gap-2 rounded-t-lg border-b-2 px-3 pb-3 pt-2 text-sm font-semibold transition-colors",
                  selected
                    ? "border-brand bg-tint text-brand-text"
                    : "border-transparent text-muted hover:border-border hover:text-ink",
                ].join(" ")}
              >
                {tab.label}
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    selected ? "bg-tint text-brand-text" : "bg-page text-muted"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab panel */}
      <div
        id={`panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        className="space-y-4"
      >
        {/* Panel header with the Add button for the active tab */}
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-ink">
            {isTeamTab ? "Teams" : "Services"}
          </h2>
          <Button size="sm" onClick={() => openAddModal(isTeamTab ? "team" : "service")}>
            {isTeamTab ? "+ Add team" : "+ Add service"}
          </Button>
        </div>

        {/* Loading state */}
        {loading ? (
          <div className="rounded-xl border border-border bg-surface shadow-sm">
            <Loader label={isTeamTab ? "Loading teams..." : "Loading services..."} />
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
        ) : itemCount === 0 ? (
          /* Empty state */
          <EmptyState
            title={isTeamTab ? "No teams yet" : "No services yet"}
            message={
              isTeamTab
                ? "Create a team so costs and budgets can be assigned to it."
                : "Add the cloud services your teams use (for example EC2 on AWS)."
            }
            action={
              <Button size="sm" onClick={() => openAddModal(isTeamTab ? "team" : "service")}>
                {isTeamTab ? "+ Add team" : "+ Add service"}
              </Button>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-subtle text-left text-xs font-semibold uppercase tracking-wide text-muted">
                  {isTeamTab ? (
                    <tr>
                      <th scope="col" className="px-4 py-3">Name</th>
                      <th scope="col" className="px-4 py-3">Description</th>
                      <th scope="col" className="px-4 py-3">Created</th>
                      <th scope="col" className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  ) : (
                    <tr>
                      <th scope="col" className="px-4 py-3">Name</th>
                      <th scope="col" className="px-4 py-3">Provider</th>
                      <th scope="col" className="px-4 py-3">Category</th>
                      <th scope="col" className="px-4 py-3">Created</th>
                      <th scope="col" className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  )}
                </thead>

                <tbody className="divide-y divide-border">
                  {isTeamTab
                    ? teams.map((team) => (
                        <tr key={team._id} className="hover:bg-subtle">
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                            {team.name}
                          </td>
                          <td className="px-4 py-3 text-muted">
                            {team.description ? (
                              <span className="block max-w-md truncate" title={team.description}>
                                {team.description}
                              </span>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted">
                            {formatDate(team.createdAt)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openEditModal("team", team)}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => openDeleteModal("team", team)}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    : services.map((service) => (
                        <tr key={service._id} className="hover:bg-subtle">
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                            {service.name}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                PROVIDER_STYLES[service.provider] || PROVIDER_STYLES.Other
                              }`}
                            >
                              {service.provider}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted">
                            {CATEGORY_LABELS[service.category] || service.category}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted">
                            {formatDate(service.createdAt)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openEditModal("service", service)}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => openDeleteModal("service", service)}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ---------- Add / Edit modal (shared by teams and services) ---------- */}
      <Modal
        open={formOpen}
        onClose={closeFormModal}
        title={`${editingItem ? "Edit" : "Add"} ${isTeamForm ? "team" : "service"}`}
        footer={
          <>
            <Button variant="secondary" onClick={closeFormModal} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="admin-form" loading={saving} disabled={saving}>
              {editingItem ? "Save changes" : isTeamForm ? "Add team" : "Add service"}
            </Button>
          </>
        }
      >
        <form id="admin-form" onSubmit={handleFormSubmit} noValidate className="space-y-4">
          {/* Server errors, e.g. 409 "A team named "Platform" already exists" */}
          <ErrorMessage message={formServerError?.message} errors={formServerError?.errors} />

          <Input
            id="admin-name"
            name="name"
            type="text"
            label={isTeamForm ? "Team name" : "Service name"}
            placeholder={isTeamForm ? "e.g. Platform" : "e.g. EC2"}
            value={form.name}
            onChange={handleFormChange}
            error={formErrors.name}
          />

          {isTeamForm ? (
            <div className="space-y-1.5">
              <label
                htmlFor="admin-description"
                className="flex items-center justify-between text-sm font-medium text-ink"
              >
                <span>Description (optional)</span>
                <span className="text-xs font-normal text-muted">
                  {form.description.length}/500
                </span>
              </label>
              <textarea
                id="admin-description"
                name="description"
                rows={3}
                maxLength={500}
                placeholder="What does this team own?"
                value={form.description}
                onChange={handleFormChange}
                className={`block w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink shadow-sm placeholder:text-muted transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  formErrors.description
                    ? "border-danger focus:border-danger"
                    : "border-border focus:border-accent"
                }`}
              />
              {formErrors.description && (
                <p className="text-sm text-danger">{formErrors.description}</p>
              )}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                id="admin-provider"
                name="provider"
                label="Provider"
                value={form.provider}
                onChange={handleFormChange}
                error={formErrors.provider}
              >
                <option value="">Select a provider</option>
                {PROVIDERS.map((provider) => (
                  <option key={provider} value={provider}>
                    {provider}
                  </option>
                ))}
              </Select>

              <Select
                id="admin-category"
                name="category"
                label="Category"
                value={form.category}
                onChange={handleFormChange}
                error={formErrors.category}
              >
                <option value="">Select a category</option>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </form>
      </Modal>

      {/* ---------- Delete confirmation modal ---------- */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={closeDeleteModal}
        title={deleteTarget?.type === "service" ? "Delete service" : "Delete team"}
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
              {deleteTarget?.type === "service" ? "Delete service" : "Delete team"}
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <div className="space-y-4">
            {/* Shown when the server refuses with 409 (item still in use) */}
            <ErrorMessage message={deleteError} />

            <p className="text-sm text-muted">
              Are you sure you want to delete the {deleteTarget.type}{" "}
              <span className="font-semibold text-ink">
                &ldquo;{deleteTarget.item.name}&rdquo;
                {deleteTarget.type === "service" && deleteTarget.item.provider
                  ? ` (${deleteTarget.item.provider})`
                  : ""}
              </span>
              ? This cannot be undone.
            </p>

            {deleteTarget.type === "team" && deleteTarget.item.description && (
              <p className="rounded-lg bg-page p-3 text-sm text-muted">
                {deleteTarget.item.description}
              </p>
            )}

            <p className="text-xs text-muted">
              {deleteTarget.type === "team"
                ? "A team that still has cost entries cannot be deleted."
                : "A service that is still used by cost entries cannot be deleted."}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Admin;
