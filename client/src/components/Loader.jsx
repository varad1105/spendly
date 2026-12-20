/**
 * Spinning loader.
 *   fullPage = true  -> centres in the middle of the whole screen (used while
 *                       checking the session on first load)
 *   fullPage = false -> small block for use inside a page or card
 */
const Loader = ({ label = "Loading...", fullPage = false }) => {
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center gap-3 ${
        fullPage ? "min-h-screen" : "py-12"
      }`}
    >
      <span
        className="h-8 w-8 animate-spin rounded-full border-4 border-tint border-t-brand"
        aria-hidden="true"
      />
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
};

export default Loader;
