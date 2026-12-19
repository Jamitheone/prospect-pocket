// Prospect Pocket: date helpers. Pure. Dates are plain "YYYY-MM-DD" strings in the device's local calendar,
// so a follow-up set for "Nov 12" means Nov 12 wherever the phone is, with no time zone surprises.

const pad = (n) => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Local calendar date of a Date object (never UTC, which would flip the day in the evening).
export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isValidISODate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

const toUTC = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

// Whole days from a to b (b minus a). Both must be valid ISO dates.
export function daysBetween(a, b) {
  return Math.round((toUTC(b) - toUTC(a)) / 86400000);
}

export function addDays(iso, n) {
  const t = new Date(toUTC(iso) + n * 86400000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

// "none" | "overdue" | "today" | "upcoming"
export function followUpStatus(nextFollowUp, today) {
  if (!isValidISODate(nextFollowUp) || !isValidISODate(today)) return "none";
  const diff = daysBetween(today, nextFollowUp);
  if (diff < 0) return "overdue";
  if (diff === 0) return "today";
  return "upcoming";
}

// Short human label: "Today", "Tomorrow", "Yesterday", "Nov 12", or "Nov 12, 2027" when the year differs.
export function formatDate(iso, today) {
  if (!isValidISODate(iso)) return "";
  if (isValidISODate(today)) {
    const diff = daysBetween(today, iso);
    if (diff === 0) return "Today";
    if (diff === 1) return "Tomorrow";
    if (diff === -1) return "Yesterday";
  }
  const [y, m, d] = iso.split("-").map(Number);
  const base = `${MONTHS[m - 1]} ${d}`;
  return isValidISODate(today) && today.slice(0, 4) !== String(y) ? `${base}, ${y}` : base;
}
