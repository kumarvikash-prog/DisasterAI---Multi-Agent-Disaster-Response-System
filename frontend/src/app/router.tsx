import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import {
  LoginPage,
  RegisterPage,
  RequireAuthority,
  RequireCitizen,
  useAuth,
} from "../features/auth";
import { AuthorityLayout } from "../features/authority-navigation";
import { AuthorityHomePage } from "../pages/AuthorityHomePage";
import { IncidentsPage } from "../pages/IncidentsPage";
import { HospitalsPage } from "../pages/HospitalsPage";
import { ResourcesPage } from "../pages/ResourcesPage";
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
              <AuthorityLayout />
            </RequireAuthority>
          }
        >
          <Route index element={<AuthorityHomePage />} />
          <Route path="incidents" element={<IncidentsPage />} />
          <Route path="resources" element={<ResourcesPage />} />
          <Route path="hospitals" element={<HospitalsPage />} />
        </Route>
        <Route path="/status" element={<StatusPage />} />
        <Route path="*" element={<RootRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}

