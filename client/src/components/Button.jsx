// Reusable button with a few colour variants, sizes and a built-in loading state.
const VARIANT_CLASSES = {
  // Primary: emerald background with navy text (accessible contrast); darker
  // emerald on hover/press.
  primary:
    "bg-brand text-ink shadow-sm hover:bg-brand-dark active:bg-brand-dark",
  secondary:
    "border border-border bg-surface text-ink shadow-sm hover:bg-page",
  danger:
    "bg-danger text-ink shadow-sm hover:bg-danger/90",
  ghost:
    "text-muted hover:bg-page hover:text-ink",
  // Outline variant for use on the dark navy navbar.
  outline:
    "border border-surface/40 bg-transparent text-surface hover:bg-surface/10 hover:text-surface",
};

const SIZE_CLASSES = {
  sm: "px-3 py-1.5 text-sm",
  md: "px-4 py-2 text-sm",
  lg: "px-5 py-2.5 text-base",
};

const Button = ({
  children,
  type = "button", // "button" by default so it never submits a form by accident
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  fullWidth = false,
  className = "",
  ...props
}) => {
  return (
    <button
      type={type}
      // A button that is loading should also be disabled, so it can't be
      // clicked twice while a request is in flight.
      disabled={disabled || loading}
      className={[
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        "disabled:cursor-not-allowed disabled:opacity-60",
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        fullWidth ? "w-full" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {loading && (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
};

export default Button;
