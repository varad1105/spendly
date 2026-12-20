import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../services/api";
import { useToast } from "../components/Toast";
import Button from "../components/Button";
import Input from "../components/Input";
import ErrorMessage from "../components/ErrorMessage";
import Loader from "../components/Loader";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Client-side validation that mirrors the backend's login rules.
 * Returns an object like { email: "Email is required" }; empty object = valid.
 */
const validateLoginForm = ({ email, password }) => {
  const errors = {};

  if (!email.trim()) {
    errors.email = "Email is required";
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    errors.email = "Enter a valid email address";
  }

  if (!password) {
    errors.password = "Password is required";
  }

  return errors;
};

const Login = () => {
  const { user, loading, login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // If ProtectedRoute sent us here, go back to the page they tried to open.
  const redirectTo = location.state?.from || "/dashboard";

  // First load: still checking whether a saved token is valid.
  if (loading) {
    return <Loader fullPage label="Checking your session..." />;
  }

  // Already logged in (e.g. typed /login manually) -> straight to the app.
  if (user) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({ ...previous, [name]: value }));
    // Clear this field's error and the server banner as soon as the user edits.
    setFieldErrors((previous) => ({ ...previous, [name]: undefined }));
    setServerError(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setServerError(null);

    // 1. Validate on the client first - no request is sent if the form is invalid.
    const errors = validateLoginForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    // 2. Ask the backend. On success AuthContext stores the token and user.
    setSubmitting(true);
    try {
      const loggedInUser = await login(form.email.trim(), form.password);
      showToast(`Welcome back, ${loggedInUser.name}!`, "success");
      navigate(redirectTo, { replace: true });
    } catch (error) {
      // 3. Show the server's message (e.g. "Invalid email or password").
      setServerError({
        message: getErrorMessage(error, "Login failed. Please try again."),
        errors: error.response?.data?.errors,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-page px-4 py-12">
      <div className="w-full max-w-md">
        {/* Brand + heading */}
        <div className="mb-8 text-center">
          <Link to="/" className="inline-flex items-center gap-2 text-2xl font-bold text-brand-text">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-lg font-bold text-ink">
              S
            </span>
            Spendly
          </Link>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-ink">
            Welcome back
          </h1>
          <p className="mt-2 text-sm text-muted">
            Log in to track cloud spend and stay on top of your budgets.
          </p>
        </div>

        {/* Card */}
        <div className="rounded-xl border border-border bg-surface p-6 shadow-sm sm:p-8">
          {/* noValidate: we use our own validation messages instead of browser popups */}
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <ErrorMessage message={serverError?.message} errors={serverError?.errors} />

            <Input
              id="email"
              name="email"
              type="email"
              label="Email"
              placeholder="you@company.com"
              autoComplete="email"
              value={form.email}
              onChange={handleChange}
              error={fieldErrors.email}
            />

            <Input
              id="password"
              name="password"
              type="password"
              label="Password"
              placeholder="Enter your password"
              autoComplete="current-password"
              value={form.password}
              onChange={handleChange}
              error={fieldErrors.password}
            />

            <Button type="submit" fullWidth loading={submitting} disabled={submitting}>
              {submitting ? "Logging in..." : "Log in"}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-muted">
          Don&apos;t have an account?{" "}
          <Link to="/register" className="font-semibold text-accent hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Login;
