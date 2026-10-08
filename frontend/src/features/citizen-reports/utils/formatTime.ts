/**
 * Relative time formatter for citizen reports.
 */

export function formatSubmittedTime(isoTimestamp: string): string {
  try {
    const timestampMs = new Date(isoTimestamp).getTime();
    if (isNaN(timestampMs)) {
      return "Recently";
    }

    const diffSeconds = Math.floor((Date.now() - timestampMs) / 1000);

    if (diffSeconds < 60) {
      return "Just now";
    }

    const minutes = Math.floor(diffSeconds / 60);
    if (minutes < 60) {
      return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
    }

    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
    }

    const days = Math.floor(hours / 24);
    return `${days} ${days === 1 ? "day" : "days"} ago`;
  } catch {
    return "Recently";
  }
}

/**
 * Format ISO timestamp into exact date and time (e.g. "Oct 8, 2026, 11:08 AM").
 */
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

/**
 * Combined display of exact date/time and relative time.
 * E.g. "Oct 8, 2026, 11:08 AM (4 minutes ago)"
 */
export function formatReportTimestamp(
  isoTimestamp: string,
  includeSeconds: boolean = false,
): string {
  const exact = formatExactDateTime(isoTimestamp, includeSeconds);
  const relative = formatSubmittedTime(isoTimestamp);
  return `${exact} (${relative})`;
}

