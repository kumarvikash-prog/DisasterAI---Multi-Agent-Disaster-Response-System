/**
 * Human-friendly relative time formatter for UTC timestamps.
 */

export function formatRelativeTime(isoTimestamp: string): string {
  try {
    const timestampMs = new Date(isoTimestamp).getTime();
    if (isNaN(timestampMs)) {
      return "Updated recently";
    }

    const diffSeconds = Math.floor((Date.now() - timestampMs) / 1000);

    // Negative or very recent due to slight clock skew
    if (diffSeconds < 60) {
      return "Updated just now";
    }

    const minutes = Math.floor(diffSeconds / 60);
    if (minutes < 60) {
      return `Updated ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
    }

    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      return `Updated ${hours} ${hours === 1 ? "hour" : "hours"} ago`;
    }

    const days = Math.floor(hours / 24);
    return `Updated ${days} ${days === 1 ? "day" : "days"} ago`;
  } catch {
    return "Updated recently";
  }
}
