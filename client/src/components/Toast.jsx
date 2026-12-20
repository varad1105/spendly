import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

/**
 * Toasts are small pop-up notifications shown in the bottom-right corner.
 *
 * Setup: <ToastProvider> wraps the app (see App.jsx) and renders all toasts.
 * Usage anywhere inside it:
 *
 *   const { showToast } = useToast();
 *   showToast("Cost entry created", "success");
 *
 * The <Toast> component itself can also be used directly:
 *   <Toast message="Saved" type="success" onClose={() => ...} />
 */

const TOAST_STYLES = {
  success: "border-brand bg-tint text-brand-text",
  error: "border-danger bg-danger-bg text-danger",
  warning: "border-warning bg-warning-bg text-warning",
  info: "border-accent bg-surface text-ink",
};

export const Toast = ({ message, type = "info", onClose, duration = 4000 }) => {
  // Keep the latest onClose in a ref so the auto-dismiss timer below is only
  // started once per toast, even if the parent re-renders.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    // duration <= 0 means "stay until manually closed".
    if (!duration) {
      return undefined;
    }

    const timer = setTimeout(() => {
      onCloseRef.current?.();
    }, duration);

    return () => clearTimeout(timer);
  }, [duration]);

  return (
    <div
      role="status"
      className={`pointer-events-auto flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${
        TOAST_STYLES[type] || TOAST_STYLES.info
      }`}
    >
      <p className="flex-1 font-medium">{message}</p>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="rounded p-0.5 opacity-60 transition hover:opacity-100"
        >
          &times;
        </button>
      )}
    </div>
  );
};

const ToastContext = createContext(null);

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = "info") => {
      // Date.now() can repeat within the same millisecond, so add a random part.
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((current) => [...current, { id, message, type }]);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      {/* Toast stack: fixed bottom-right, above everything else */}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            message={toast.message}
            type={toast.type}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error("useToast must be used inside a ToastProvider");
  }

  return context;
};
