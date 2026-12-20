import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";

export const DEMO_EMAIL = import.meta.env.VITE_DEMO_EMAIL || "admin@spendly.com";
export const DEMO_UNAVAILABLE_MESSAGE =
  "Demo is unavailable right now, please register instead.";

// The demo account is identified by its email from the environment.
export const isDemoUser = (user) => {
  return (
    typeof user?.email === "string" &&
    user.email.toLowerCase() === DEMO_EMAIL.toLowerCase()
  );
};

/**
 * Shared one-click demo login used by PublicNavbar, Hero and CTA.
 * Calls AuthContext.login with the seeded demo credentials, then opens the
 * dashboard. Any failure (including missing env vars) shows one friendly error.
 */
const useDemoLogin = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState(null);

  const tryDemoLogin = async () => {
    setDemoError(null);

    const password = import.meta.env.VITE_DEMO_PASSWORD;
    if (!DEMO_EMAIL || !password) {
      setDemoError(DEMO_UNAVAILABLE_MESSAGE);
      return;
    }

    setDemoLoading(true);
    try {
      await login(DEMO_EMAIL, password);
      navigate("/dashboard", { replace: true });
    } catch {
      setDemoError(DEMO_UNAVAILABLE_MESSAGE);
    } finally {
      setDemoLoading(false);
    }
  };

  return { demoLoading, demoError, tryDemoLogin };
};

export default useDemoLogin;
