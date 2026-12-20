import { useId } from "react";

/**
 * Labeled dropdown, styled to match <Input>.
 *
 * Usage:
 *   <Select label="Team" name="team" value={form.team} onChange={handleChange}
 *           error={fieldErrors.team}>
 *     <option value="">Select a team</option>
 *     {teams.map((team) => (
 *       <option key={team._id} value={team._id}>{team.name}</option>
 *     ))}
 *   </Select>
 */
const Select = ({ label, error, hint, id, className = "", children, ...props }) => {
  // Stable unique id so <label htmlFor> and the error text point at this select.
  const generatedId = useId();
  const selectId = id || generatedId;

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-ink"
        >
          {label}
        </label>
      )}

      <select
        id={selectId}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${selectId}-error` : undefined}
        className={[
          "block w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink shadow-sm",
          "transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          error
            ? "border-danger focus:border-danger"
            : "border-border focus:border-accent",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...props}
      >
        {children}
      </select>

      {error ? (
        <p id={`${selectId}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
};

export default Select;
