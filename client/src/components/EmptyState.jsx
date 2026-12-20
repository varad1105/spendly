/**
 * Friendly placeholder for empty lists / no-data situations.
 *
 * Props:
 *   title   - short heading, e.g. "No cost entries yet"
 *   message - optional explanation
 *   action  - optional element (usually a <Button> or <Link>) shown below
 */
const EmptyState = ({ title = "Nothing here yet", message, action = null }) => {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-page px-6 py-12 text-center">
      <div
        className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-tint text-brand-text"
        aria-hidden="true"
      >
        <svg
          className="h-6 w-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z" />
          <path d="M3 7.5 12 12l9-4.5" />
          <path d="M12 12v9" />
        </svg>
      </div>

      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {message && <p className="mt-1 max-w-sm text-sm text-muted">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};

export default EmptyState;
