/**
 * Authority Operations Home Page (M1.7).
 * Displays live system statistics, resource capacity overview,
 * and system operations dashboard.
 */

import { AuthorityDashboard } from "../features/authority-incidents/AuthorityDashboard";

export function AuthorityHomePage() {
  return (
    <div className="w-full">
      <AuthorityDashboard />
    </div>
  );
}
