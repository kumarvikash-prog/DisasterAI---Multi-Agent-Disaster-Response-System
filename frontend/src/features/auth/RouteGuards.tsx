/**
 * Route guard components.
 *
 * <RequireAuth>      — redirect to /login if unauthenticated.
 * <RequireCitizen>   — redirect to /authority if user is AUTHORITY.
 * <RequireAuthority> — redirect to /citizen if user is CITIZEN.
 *
 * Shows a full-page spinner while auth status is loading.
 */

import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthContext } from "./AuthContext";

function LoadingScreen() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
        color: "#94a3b8",
        fontSize: "1rem",
        gap: "0.75rem",
      }}
    >
      <span
        style={{
          width: 24,
          height: 24,
          border: "3px solid #334155",
          borderTopColor: "#3b82f6",
          borderRadius: "50%",
          display: "inline-block",
          animation: "spin 0.8s linear infinite",
        }}
      />
      Loading…
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuthContext();
  const location = useLocation();

  if (status === "loading") return <LoadingScreen />;
  if (status === "unauthenticated") {
    const fromPath = location.pathname + location.search;
    return <Navigate to="/login" state={{ from: fromPath }} replace />;
  }
  return <>{children}</>;
}

export function RequireCitizen({ children }: { children: ReactNode }) {
  const { status, user } = useAuthContext();
  const location = useLocation();

  if (status === "loading") return <LoadingScreen />;
  if (status === "unauthenticated") {
    const fromPath = location.pathname + location.search;
    return <Navigate to="/login" state={{ from: fromPath }} replace />;
  }
  if (user?.role === "AUTHORITY") {
    return <Navigate to="/authority" replace />;
  }
  return <>{children}</>;
}

export function RequireAuthority({ children }: { children: ReactNode }) {
  const { status, user } = useAuthContext();
  const location = useLocation();

  if (status === "loading") return <LoadingScreen />;
  if (status === "unauthenticated") {
    const fromPath = location.pathname + location.search;
    return <Navigate to="/login" state={{ from: fromPath }} replace />;
  }
  if (user?.role === "CITIZEN") {
    return <Navigate to="/citizen" replace />;
  }
  return <>{children}</>;
}
