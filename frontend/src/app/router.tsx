import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import {
  LoginPage,
  RegisterPage,
  RequireAuthority,
  RequireCitizen,
  useAuth,
} from "../features/auth";
import { AuthorityHomePage } from "../pages/AuthorityHomePage";
import { CitizenHomePage } from "../pages/CitizenHomePage";
import { StatusPage } from "../pages/StatusPage";

function RootRedirect() {
  const { status, user } = useAuth();

  if (status === "loading") {
    return null;
  }
  if (status === "unauthenticated" || !user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={user.role === "AUTHORITY" ? "/authority" : "/citizen"} replace />;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/citizen"
          element={
            <RequireCitizen>
              <CitizenHomePage />
            </RequireCitizen>
          }
        />
        <Route
          path="/authority"
          element={
            <RequireAuthority>
              <AuthorityHomePage />
            </RequireAuthority>
          }
        />
        <Route path="/status" element={<StatusPage />} />
        <Route path="*" element={<RootRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
