import { useId } from "react";

/**
 * Labeled text input with inline error and hint text.
 *
 * Usage:
 *   <Input label="Email" name="email" type="email" value={email}
 *          onChange={handleChange} error={fieldErrors.email} />
 *
 * Any extra props (placeholder, autoComplete, name, type, ...) are passed
 * straight through to the underlying <input>.
 */
const Input = ({ label, error, hint, id, className = "", ...props }) => {
  // useId gives every input a stable, unique id even if none is passed in,
  // so the <label htmlFor> and error message can point at the right input.
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-ink"
        >
          {label}
        </label>
      )}

      <input
        id={inputId}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
        className={[
          "block w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink shadow-sm",
          "placeholder:text-muted transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          error
            ? "border-danger focus:border-danger"
            : "border-border focus:border-accent",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...props}
      />

      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
};

export default Input;
