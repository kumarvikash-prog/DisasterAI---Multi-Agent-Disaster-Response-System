export function formatRelativeTime(isoTimestamp: string): string {
  try {
    const timestampMs = new Date(isoTimestamp).getTime();
    if (isNaN(timestampMs)) return "Recently";
    const diffSeconds = Math.floor((Date.now() - timestampMs) / 1000);
    if (diffSeconds < 60) return "Just now";
    const minutes = Math.floor(diffSeconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  } catch {
    return "Recently";
  }
}

export function formatExactDateTime(
  isoTimestamp: string,
  includeSeconds: boolean = false,
): string {
  try {
    const d = new Date(isoTimestamp);
    if (isNaN(d.getTime())) {
      return "Unknown date";
    }
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...(includeSeconds ? { second: "2-digit" } : {}),
      hour12: true,
    });
  } catch {
    return "Unknown date";
  }
}

export function formatIncidentTimestamp(
  isoTimestamp: string,
  includeSeconds: boolean = false,
): string {
  const exact = formatExactDateTime(isoTimestamp, includeSeconds);
  const relative = formatRelativeTime(isoTimestamp);
  return `${exact} (${relative})`;
}

const HAZARD_MAP: Record<string, { label: string; icon: string }> = {
  FIRE: { label: "Fire", icon: "🔥" },
  FLOOD: { label: "Flood", icon: "🌊" },
  EARTHQUAKE: { label: "Earthquake", icon: "🏚️" },
  BUILDING_COLLAPSE: { label: "Building Collapse", icon: "🏢" },
  LANDSLIDE: { label: "Landslide", icon: "⛰️" },
  ROAD_ACCIDENT: { label: "Road Accident", icon: "🚗" },
  OTHER: { label: "Hazard Alert", icon: "⚠️" },
};

export function getHazardInfo(hazard: string): { label: string; icon: string } {
  const normalized = hazard.toUpperCase().replace(/\s+/g, "_");
  return HAZARD_MAP[normalized] || { label: hazard.replace(/_/g, " "), icon: "⚠️" };
}

export function formatResourceName(key: string): string {
  return key
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}
