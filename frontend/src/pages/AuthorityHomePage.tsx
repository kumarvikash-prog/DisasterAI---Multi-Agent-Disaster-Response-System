/**
 * Authority Operations Home Page (M1.7).
 * Displays live system statistics, resource capacity overview,
 * and the authority incident operations queue.
 */

import { AuthorityDashboard } from "../features/authority-incidents/AuthorityDashboard";
import { IncidentQueue } from "../features/authority-incidents/IncidentQueue";

export function AuthorityHomePage() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2.5rem", width: "100%" }}>
      <AuthorityDashboard />
      <IncidentQueue />
    </div>
  );
}
