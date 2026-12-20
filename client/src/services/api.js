import axios from "axios";

// Key used to store the JWT in localStorage. Exported so AuthContext uses
// the exact same key.
export const TOKEN_KEY = "spendly_token";

// All requests go to VITE_API_URL (e.g. http://localhost:5000/api).
// The fallback keeps local development working even if .env is missing.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  headers: { "Content-Type": "application/json" },
});

// --- Request interceptor -------------------------------------------------
// Runs before every request: if we have a token, attach it as a Bearer token.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// --- Response interceptor ------------------------------------------------
// A 401 on a normal API call means the token is missing, invalid or expired.
// Clear it and send the user back to /login.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || "";

    // Login and register also return 401 (e.g. wrong password). Those are
    // form errors that the page shows inline, so we must NOT reload the page.
    const isAuthEndpoint =
      requestUrl.includes("/auth/login") || requestUrl.includes("/auth/register");

    if (status === 401 && !isAuthEndpoint) {
      localStorage.removeItem(TOKEN_KEY);

      // Avoid a reload loop if we are already on a public auth page.
      const { pathname } = window.location;
      if (pathname !== "/login" && pathname !== "/register") {
        // Full page redirect: the app reloads with a clean, logged-out state.
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  }
);

/**
 * Small helper to pull a readable message out of an Axios error.
 * Backend errors look like { success: false, message, errors }.
 */
export const getErrorMessage = (
  error,
  fallback = "Something went wrong. Please try again."
) => {
  return error?.response?.data?.message || error?.message || fallback;
};

export default api;
