/**
 * Red alert box for errors.
 *
 * Props:
 *   message   - the main error message (e.g. "Invalid email or password")
 *   errors    - optional object of field errors from the API,
 *               e.g. { email: '"email" must be a valid email' }
 *   onDismiss - optional callback; when given, a close button is shown
 *
 * Renders nothing when there is nothing to show.
 */
const ErrorMessage = ({ message, errors = null, onDismiss }) => {
  // Backend `errors` can be an object (field -> message) or null.
  const errorList =
    errors && typeof errors === "object" ? Object.values(errors).filter(Boolean) : [];

  if (!message && errorList.length === 0) {
    return null;
  }

  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-danger bg-danger-bg px-4 py-3 text-sm text-danger"
    >
      <svg
        className="mt-0.5 h-5 w-5 shrink-0 text-danger"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zm-.75-11.25a.75.75 0 011.5 0v4.5a.75.75 0 01-1.5 0v-4.5zM10 14.5a1 1 0 100-2 1 1 0 000 2z"
          clipRule="evenodd"
        />
      </svg>

      <div className="flex-1 space-y-1">
        {message && <p className="font-medium">{message}</p>}
        {errorList.length > 0 && (
          <ul className="list-inside list-disc space-y-0.5">
            {errorList.map((text, index) => (
              <li key={index}>{String(text)}</li>
            ))}
          </ul>
        )}
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="rounded p-0.5 text-danger transition hover:bg-surface"
        >
          &times;
        </button>
      )}
    </div>
  );
};

export default ErrorMessage;
