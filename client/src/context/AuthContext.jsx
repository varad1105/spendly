import { createContext, useContext, useEffect, useState } from "react";

import api, { TOKEN_KEY } from "../services/api";

const AuthContext = createContext(null);

/**
 * Holds the logged-in user for the whole app and exposes:
 *   user      - the logged-in user object, or null
 *   loading   - true while we are restoring the session on first load
 *   loggedOut - true after the user clicked Logout (as opposed to a session
 *               that simply expired); lets ProtectedRoute avoid remembering
 *               the previous user's page as the post-login destination
 *   login     - (email, password) => logs in, stores token, sets user
 *   register  - (name, email, password) => creates account, stores token, sets user
 *   logout    - clears token and user
 */
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loggedOut, setLoggedOut] = useState(false);

  // On app load: if a token exists in localStorage, ask the API who it belongs
  // to. A valid token returns the user and restores the session across reloads.
  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem(TOKEN_KEY);

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        // The request interceptor attaches the token automatically.
        const response = await api.get("/auth/me");
        setUser(response.data.data.user);
      } catch (error) {
        // Token invalid or expired: the response interceptor already removed
        // it on a 401. Remove it here too for network/server errors, so the
        // app never keeps retrying with a bad token.
        localStorage.removeItem(TOKEN_KEY);
        setUser(null);
      } finally {
        // Finished checking, whether it worked or not.
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (email, password) => {
    const response = await api.post("/auth/login", { email, password });

    // Backend shape: { success: true, data: { user, token } }
    const { user: loggedInUser, token } = response.data.data;

    localStorage.setItem(TOKEN_KEY, token);
    setLoggedOut(false);
    setUser(loggedInUser);

    return loggedInUser;
  };

  const register = async (name, email, password) => {
    const response = await api.post("/auth/register", { name, email, password });

    // Registering also logs the user in (the backend returns a token).
    const { user: newUser, token } = response.data.data;

    localStorage.setItem(TOKEN_KEY, token);
    setLoggedOut(false);
    setUser(newUser);

    return newUser;
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setLoggedOut(true);
    setUser(null);
  };

  const value = { user, loading, loggedOut, login, register, logout };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/**
 * Custom hook so components can simply call useAuth() instead of
 * importing useContext(AuthContext) every time.
 */
export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }

  return context;
};
