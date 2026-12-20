import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import Loader from "./Loader";

/**
 * Blocks its child routes until the user is logged in.
 *
 * - While the session is being restored on first load -> show a loader
 *   (without this, a logged-in user would be bounced to /login on refresh).
 * - Not logged in -> redirect to /login and remember which page they wanted,
 *   so Login can send them back there afterwards. The exception is an explicit
 *   logout: then there is nothing to return to, so the next login lands on the
 *   dashboard instead of the previous user's last page.
 * - Logged in -> render the nested routes (<Outlet />).
 */
const ProtectedRoute = () => {
  const { user, loading, loggedOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Loader fullPage label="Checking your session..." />;
  }

  if (!user) {
    const state = loggedOut
      ? undefined
      : { from: location.pathname + location.search };
    return <Navigate to="/login" replace state={state} />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
