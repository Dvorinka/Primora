export function formatDate(value?: string | Date | null): string {
  if (!value) return "Never";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** "5 min ago", "in 3 h". Falls back to the date after a month. */
export function relative(value?: string | null, now = Date.now()): string {
  if (!value) return "never";
  const at = new Date(value).getTime();
  if (Number.isNaN(at)) return "unknown";
  const minutes = Math.round((now - at) / 60_000);
  const size = Math.abs(minutes);
  if (size < 1) return "just now";
  if (size > 60 * 24 * 30) return formatDate(value);
  const text = size < 60 ? `${size} min` : size < 60 * 24 ? `${Math.round(size / 60)} h` : `${Math.round(size / 1440)} d`;
  return minutes > 0 ? `${text} ago` : `in ${text}`;
}

export function formatBytes(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "0 B";
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = value;
  let unit = -1;
  do {
    size /= 1024;
    unit++;
  } while (size >= 1024 && unit < units.length - 1);
  return `${size.toFixed(size >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? one : many}`;
}
