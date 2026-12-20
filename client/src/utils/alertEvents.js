// Tiny browser event bus used to keep the navbar unread-alert badge in sync
// when an alert is read or a mutation can create/remove alerts, without
// requiring a global state library.
export const ALERTS_CHANGED_EVENT = "spendly:alerts-changed";

export const notifyAlertsChanged = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ALERTS_CHANGED_EVENT));
  }
};
