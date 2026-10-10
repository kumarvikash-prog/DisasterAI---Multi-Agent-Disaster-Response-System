/**
 * Authority Incident Operations Queue Page.
 * Displays the live triage operations queue, search, filtering,
 * and persistent right-side incident inspector.
 */

import { IncidentQueue } from "../features/authority-incidents/IncidentQueue";

export function IncidentsPage() {
  return (
    <div className="w-full">
      <IncidentQueue />
    </div>
  );
}
