import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../services/api";
import { useToast } from "../components/Toast";
import Button from "../components/Button";
import Input from "../components/Input";
import ErrorMessage from "../components/ErrorMessage";
import Loader from "../components/Loader";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Client-side validation that mirrors the backend's register rules
 * (name 2-50 chars, valid email, password at least 8 chars) plus a
 * "confirm password" check so typos are caught before submitting.
 */
const validateRegisterForm = ({ name, email, password, confirmPassword }) => {
  const errors = {};

  const trimmedName = name.trim();
  if (!trimmedName) {
    errors.name = "Name is required";
  } else if (trimmedName.length < 2) {
    errors.name = "Name must be at least 2 characters";
  } else if (trimmedName.length > 50) {
    errors.name = "Name must be at most 50 characters";
  }

  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    errors.email = "Email is required";
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = "Enter a valid email address";
  }

  if (!password) {
    errors.password = "Password is required";
  } else if (password.length < 8) {
    errors.password = "Password must be at least 8 characters";
  } else if (password.length > 128) {
    errors.password = "Password must be at most 128 characters";
  }

  if (!confirmPassword) {
    errors.confirmPassword = "Please confirm your password";
  } else if (password !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match";
  }

  return errors;
};

const Register = () => {
  const { user, loading, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // First load: still checking whether a saved token is valid.
  if (loading) {
    return <Loader fullPage label="Checking your session..." />;
  }

  // Already logged in -> no need to see the register form.
  if (user) {
    return <Navigate to="/dashboard" replace />;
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

    // 1. Validate on the client first.
    const errors = validateRegisterForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    // 2. Create the account. The backend signs a token, so the user is
    //    logged in immediately (AuthContext stores the token and user).
    setSubmitting(true);
    try {
      const newUser = await register(form.name.trim(), form.email.trim(), form.password);
      showToast(`Welcome to Spendly, ${newUser.name}!`, "success");
      navigate("/dashboard", { replace: true });
    } catch (error) {
      // 3. Show the server's message (e.g. "Email is already registered").
      setServerError({
        message: getErrorMessage(error, "Registration failed. Please try again."),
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
            Create your account
          </h1>
          <p className="mt-2 text-sm text-muted">
            Start logging cloud costs and get alerted before budgets run out.
          </p>
        </div>

        {/* Card */}
        <div className="rounded-xl border border-border bg-surface p-6 shadow-sm sm:p-8">
          {/* noValidate: we use our own validation messages instead of browser popups */}
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <ErrorMessage message={serverError?.message} errors={serverError?.errors} />

            <Input
              id="name"
              name="name"
              type="text"
              label="Full name"
              placeholder="Jane Doe"
              autoComplete="name"
              value={form.name}
              onChange={handleChange}
              error={fieldErrors.name}
            />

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
              placeholder="Create a password"
              autoComplete="new-password"
              hint="At least 8 characters"
              value={form.password}
              onChange={handleChange}
              error={fieldErrors.password}
            />

            <Input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              label="Confirm password"
              placeholder="Repeat your password"
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={handleChange}
              error={fieldErrors.confirmPassword}
            />

            <Button type="submit" fullWidth loading={submitting} disabled={submitting}>
              {submitting ? "Creating account..." : "Create account"}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-muted">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-accent hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Register;
