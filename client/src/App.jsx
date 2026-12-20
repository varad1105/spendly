import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./components/Toast";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminRoute from "./components/AdminRoute";
import Layout from "./components/Layout";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Costs from "./pages/Costs";
import Budgets from "./pages/Budgets";
import Alerts from "./pages/Alerts";
import Admin from "./pages/Admin";

const App = () => {
  return (
    // ToastProvider is outermost so toasts can be shown from any page,
    // including right after logout redirects to /login.
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* ---------- Public routes ---------- */}
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            {/* ---------- Protected routes: require a logged-in user ---------- */}
            <Route element={<ProtectedRoute />}>
              {/* Layout renders the navbar + <Outlet /> for the pages below */}
              <Route element={<Layout />}>
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="costs" element={<Costs />} />
                <Route path="budgets" element={<Budgets />} />
                <Route path="alerts" element={<Alerts />} />

                {/* ---------- Admin-only routes ---------- */}
                <Route element={<AdminRoute />}>
                  <Route path="admin" element={<Admin />} />
                </Route>
              </Route>
            </Route>

            {/* Any unknown URL -> dashboard (ProtectedRoute sends guests to /login) */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
};

export default App;
