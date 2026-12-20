import { useEffect, useState } from "react";

import api, { getErrorMessage } from "../services/api";
import { useToast } from "../components/Toast";
import { formatDateTime } from "../services/format";
import { notifyAlertsChanged } from "../utils/alertEvents";
import Button from "../components/Button";
import Loader from "../components/Loader";
import EmptyState from "../components/EmptyState";
import ErrorMessage from "../components/ErrorMessage";

// Badge styling for each alert level.
const LEVEL_STYLES = {
  warning: {
    label: "Warning",
    badge: "border-warning bg-warning-bg text-warning",
    dot: "bg-warning",
  },
  critical: {
    label: "Critical",
    badge: "border-danger bg-danger-bg text-danger",
    dot: "bg-danger",
  },
};

const Alerts = () => {
  const { showToast } = useToast();

  const [alerts, setAlerts] = useState([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Id of the alert whose "Mark as read" request is in flight (so only that
  // row's button shows a spinner).
  const [markingId, setMarkingId] = useState(null);

  // Load alerts whenever the toggle or reload key changes.
  useEffect(() => {
    let cancelled = false;

    const loadAlerts = async () => {
      setLoading(true);
      setError(null);

      try {
        // With the toggle on, the API itself filters (?unread=true).
        const response = await api.get("/alerts", {
          params: unreadOnly ? { unread: true } : {},
        });
        if (cancelled) return;

        // Shape: { success, count, data: [{ _id, level, message, isRead, createdAt, team, budget }] }
        setAlerts(response.data.data);
      } catch (err) {
        if (cancelled) return;
        setError(getErrorMessage(err, "Could not load alerts."));
        setAlerts([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadAlerts();
    return () => {
      cancelled = true;
    };
  }, [unreadOnly, reloadKey]);

  const handleMarkAsRead = async (alert) => {
    setMarkingId(alert._id);

    try {
      const response = await api.patch(`/alerts/${alert._id}/read`);
      const updatedAlert = response.data.data;

      setAlerts((current) => {
        // When "Unread only" is on, an alert that has just been read no longer
        // belongs in the list, so remove it. Otherwise update it in place.
        if (unreadOnly) {
          return current.filter((item) => item._id !== alert._id);
        }
        return current.map((item) => (item._id === alert._id ? updatedAlert : item));
      });

      showToast("Alert marked as read", "success");
      notifyAlertsChanged();
    } catch (err) {
      showToast(getErrorMessage(err, "Could not mark the alert as read."), "error");
    } finally {
      setMarkingId(null);
    }
  };

  // Number of unread alerts currently shown (only meaningful in "all" view).
  const unreadCount = alerts.filter((alert) => !alert.isRead).length;

  // ---------- Render ----------

  return (
    <div className="space-y-6">
      {/* Page header + unread toggle */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Alerts</h1>
          <p className="mt-1 text-sm text-muted">
            Budget warnings at 80% and critical alerts at 100%. Newest first.
          </p>
        </div>

        <label className="inline-flex cursor-pointer select-none items-center gap-2 self-start rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-ink shadow-sm transition hover:bg-page sm:self-auto">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(event) => setUnreadOnly(event.target.checked)}
            className="h-4 w-4 rounded border-border text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          Unread only
        </label>
      </div>

      {/* Loading state */}
      {loading ? (
        <div className="rounded-xl border border-border bg-surface shadow-sm">
          <Loader label="Loading alerts..." />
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
      ) : alerts.length === 0 ? (
        /* Empty state */
        <EmptyState
          title={unreadOnly ? "No unread alerts" : "No alerts yet"}
          message={
            unreadOnly
              ? "You're all caught up. Turn off 'Unread only' to see alerts you've already read."
              : "When a budget reaches 80% or 100% of its limit, an alert will appear here."
          }
          action={
            unreadOnly ? (
              <Button variant="secondary" size="sm" onClick={() => setUnreadOnly(false)}>
                Show all alerts
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          {/* Small summary line */}
          <p className="text-sm text-muted">
            Showing <span className="font-semibold text-ink">{alerts.length}</span>{" "}
            {alerts.length === 1 ? "alert" : "alerts"}
            {!unreadOnly && unreadCount > 0 && (
              <>
                {" "}
                · <span className="font-semibold text-brand-text">{unreadCount} unread</span>
              </>
            )}
          </p>

          {/* Alert list */}
          <ul className="space-y-3">
            {alerts.map((alert) => {
              const styles = LEVEL_STYLES[alert.level] || LEVEL_STYLES.warning;
              const isUnread = !alert.isRead;
              const isMarking = markingId === alert._id;

              return (
                <li
                  key={alert._id}
                  className={[
                    "rounded-xl border p-4 shadow-sm transition-colors sm:p-5",
                    isUnread
                      ? "border-border border-l-4 border-l-tint bg-surface"
                      : "border-border bg-surface",
                  ].join(" ")}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      {/* Level badge + unread marker + timestamp */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles.badge}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${styles.dot}`}
                            aria-hidden="true"
                          />
                          {styles.label}
                        </span>

                        {isUnread && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-ink">
                            New
                          </span>
                        )}

                        <time
                          dateTime={alert.createdAt}
                          className="text-xs text-muted"
                        >
                          {formatDateTime(alert.createdAt)}
                        </time>
                      </div>

                      {/* Message */}
                      <p
                        className={`mt-2 text-sm ${
                          isUnread ? "font-semibold text-ink" : "text-muted"
                        }`}
                      >
                        {alert.message}
                      </p>
                    </div>

                    {/* Mark as read */}
                    <div className="shrink-0 sm:pt-0.5">
                      {isUnread ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={isMarking}
                          disabled={markingId !== null}
                          onClick={() => handleMarkAsRead(alert)}
                        >
                          Mark as read
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                          <svg
                            className="h-4 w-4"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                            aria-hidden="true"
                          >
                            <path
                              fillRule="evenodd"
                              d="M16.704 5.29a.75.75 0 010 1.06l-7.5 7.5a.75.75 0 01-1.06 0l-3.5-3.5a.75.75 0 111.06-1.06l2.97 2.97 6.97-6.97a.75.75 0 011.06 0z"
                              clipRule="evenodd"
                            />
                          </svg>
                          Read
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
};

export default Alerts;
