import { Navigate, Outlet } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import Loader from "./Loader";

/**
 * Admin-only guard, nested inside ProtectedRoute.
 *
 * - Admin -> render the nested routes (<Outlet />).
 * - Logged in, but a member -> redirect to the dashboard (they have no
 *   business on admin pages).
 * - Not logged in (defensive check) -> redirect to /login.
 */
const AdminRoute = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return <Loader fullPage label="Checking your permissions..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== "admin") {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};

export default AdminRoute;
