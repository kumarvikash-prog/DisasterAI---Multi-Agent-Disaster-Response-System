import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import {
  AuthProvider,
  LoginPage,
  RegisterPage,
  RequireAuthority,
  RequireCitizen,
  useAuth,
} from "../features/auth";
import { AuthorityLayout } from "../features/authority-navigation";
import { AuthorityHomePage } from "../pages/AuthorityHomePage";
import { CitizenHomePage } from "../pages/CitizenHomePage";
import { DemoAuthorityPage } from "../pages/DemoAuthorityPage";
import { HospitalsPage } from "../pages/HospitalsPage";
import { IncidentsPage } from "../pages/IncidentsPage";
import { LandingPage } from "../pages/LandingPage";
import { ResourcesPage } from "../pages/ResourcesPage";
import { StatusPage } from "../pages/StatusPage";
import { DEMO_ENABLED } from "../shared/config/features";
import { PublicLayout } from "./PublicLayout";

function AuthRouteBoundary() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

function FallbackRedirect() {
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
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          {DEMO_ENABLED && <Route path="/demo/authority" element={<DemoAuthorityPage />} />}
        </Route>

        <Route path="/status" element={<StatusPage />} />

        <Route element={<AuthRouteBoundary />}>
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
          <Route path="*" element={<FallbackRedirect />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
