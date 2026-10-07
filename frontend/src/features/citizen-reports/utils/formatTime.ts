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
