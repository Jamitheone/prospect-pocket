// Prospect Pocket: validation and edits. Pure and non-mutating: every function returns a new list.
// `now` (a Date) is injectable so tests are deterministic; the app passes nothing and gets the real clock.
import { STAGES, LIMITS, MAX_PROSPECTS, SAMPLE_PREFIX, isSample, sampleProspects } from "./model.js";
import { isValidISODate, todayISO, addDays } from "./dates.js";

const str = (v) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS = /^[0-9+().\-\s*#xX]+$/;

// Turn raw form input into a clean value plus per-field errors. Company is the only required field.
// An empty optional field is fine, a filled one must be well formed.
export function validateInput(input = {}) {
  const v = {
    company: str(input.company),
    contact: str(input.contact),
    role: str(input.role),
    phone: str(input.phone),
    email: str(input.email),
    notes: typeof input.notes === "string" ? input.notes.trim() : "",
    stage: input.stage === undefined || input.stage === "" ? "new" : input.stage,
    nextFollowUp: str(input.nextFollowUp),
  };
  const errors = {};
  if (!v.company) errors.company = "Enter a company name.";
  for (const k of Object.keys(LIMITS)) {
    if (v[k].length > LIMITS[k]) errors[k] = errors[k] || `Keep this under ${LIMITS[k]} characters.`;
  }
  if (v.phone && !errors.phone) {
    const digits = v.phone.replace(/\D/g, "").length;
    if (!PHONE_CHARS.test(v.phone) || digits < 3 || digits > 20) errors.phone = "Enter a phone number, digits only.";
  }
  if (v.email && !errors.email && !EMAIL.test(v.email)) errors.email = "Enter an email like name@company.com.";
  if (!STAGES.includes(v.stage)) errors.stage = "Pick a stage.";
  if (v.nextFollowUp && !isValidISODate(v.nextFollowUp)) errors.nextFollowUp = "Use the format YYYY-MM-DD, for example 2026-12-01.";
  return { ok: Object.keys(errors).length === 0, errors, value: v };
}

// Smallest unused "p<number>" id. Deterministic, unique, no random or clock needed.
export function nextId(list) {
  let max = 0;
  for (const p of list) {
    const m = /^p(\d+)$/.exec(p.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `p${max + 1}`;
}

// addProspect(list, input, { id?, now? }) -> { ok, list, row?, errors? }
export function addProspect(list, input, opts = {}) {
  const check = validateInput(input);
  if (!check.ok) return { ok: false, errors: check.errors, list };
  if (list.length >= MAX_PROSPECTS) return { ok: false, errors: { company: `The list is full (${MAX_PROSPECTS} prospects).` }, list };
  const now = opts.now || new Date();
  const row = {
    id: opts.id || nextId(list),
    ...check.value,
    lastTouch: "",
    createdAt: todayISO(now),
    updatedAt: now.toISOString(),
  };
  return { ok: true, list: [...list, row], row };
}

// updateProspect(list, id, input, { now? }) keeps id, createdAt and lastTouch, replaces the typed fields.
export function updateProspect(list, id, input, opts = {}) {
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) return { ok: false, errors: { general: "That prospect no longer exists." }, list };
  const check = validateInput(input);
  if (!check.ok) return { ok: false, errors: check.errors, list };
  const now = opts.now || new Date();
  const row = { ...list[i], ...check.value, updatedAt: now.toISOString() };
  const next = list.slice();
  next[i] = row;
  return { ok: true, list: next, row };
}

export function deleteProspect(list, id) {
  if (!list.some((p) => p.id === id)) return { ok: false, list };
  return { ok: true, list: list.filter((p) => p.id !== id) };
}

// markFollowedUp(list, id, { now?, nextFollowUp? }): stamps lastTouch with today, sets the next follow-up
// (empty = none), and moves a "new" prospect to "contacted" because you just followed up with them.
export function markFollowedUp(list, id, opts = {}) {
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) return { ok: false, errors: { general: "That prospect no longer exists." }, list };
  const next = opts.nextFollowUp || "";
  if (next && !isValidISODate(next)) return { ok: false, errors: { nextFollowUp: "Invalid date." }, list };
  const now = opts.now || new Date();
  const cur = list[i];
  const row = {
    ...cur,
    lastTouch: todayISO(now),
    nextFollowUp: next,
    stage: cur.stage === "new" ? "contacted" : cur.stage,
    updatedAt: now.toISOString(),
  };
  const out = list.slice();
  out[i] = row;
  return { ok: true, list: out, row };
}

// Quick follow-up choices shown in the form and on the detail screen. `days: null` means no date.
export const FOLLOW_UP_CHOICES = [
  { label: "No date", days: null },
  { label: "Tomorrow", days: 1 },
  { label: "3 days", days: 3 },
  { label: "1 week", days: 7 },
  { label: "2 weeks", days: 14 },
];
export const followUpDate = (today, days) => (days === null ? "" : addDays(today, days));

// Sample data: replaces any sample rows already present (so pressing it twice never duplicates), keeps real rows.
export function loadSamples(list, now = new Date()) {
  const kept = list.filter((p) => !isSample(p));
  return [...kept, ...sampleProspects(todayISO(now), now.toISOString())];
}
export const removeSamples = (list) => list.filter((p) => !isSample(p));
export const hasSamples = (list) => list.some(isSample);
export { SAMPLE_PREFIX };
