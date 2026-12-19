// Prospect Pocket: the prospect record, pipeline stages, sample data and list queries. Pure and framework free,
// so every rule here is covered by `node test/check.js` without React Native.
import { addDays, followUpStatus } from "./dates.js";

// Pipeline order, left to right on the filter chips. Keys are what gets stored, labels are what people read.
export const STAGES = ["new", "contacted", "replied", "meeting", "won", "lost"];
export const STAGE_LABELS = {
  new: "New",
  contacted: "Contacted",
  replied: "Replied",
  meeting: "Meeting set",
  won: "Won",
  lost: "Lost",
};

// Hard caps on typed text. Keeps one record from bloating device storage and keeps rows readable.
export const LIMITS = { company: 80, contact: 80, role: 80, phone: 30, email: 120, notes: 2000 };
export const MAX_PROSPECTS = 5000;

// The stored shape, in one place. Every field is a plain string so the JSON round-trips exactly.
//   id, company, contact, role, phone, email, notes, stage,
//   nextFollowUp ("" or YYYY-MM-DD), lastTouch ("" or YYYY-MM-DD, set when marked followed up),
//   createdAt (YYYY-MM-DD), updatedAt (ISO timestamp, drives the Recent sort)

export const SAMPLE_PREFIX = "sample-";
export const isSample = (p) => typeof p.id === "string" && p.id.startsWith(SAMPLE_PREFIX);

// Clearly fake rows for trying the app. Names say "(sample)", phones use the reserved 555-01xx range,
// emails use example.com. Dates are relative to `today` so the follow-up states always show something useful.
export function sampleProspects(today, nowISO = "") {
  const mk = (n, company, contact, role, stage, followDays, lastDays) => ({
    id: `${SAMPLE_PREFIX}${n}`,
    company: `${company} (sample)`,
    contact,
    role,
    phone: `555-01${String(n).padStart(2, "0")}`,
    email: `sample.${n}@example.com`,
    notes: "Sample data. Not a real company or person. Remove it any time from the About screen.",
    stage,
    nextFollowUp: followDays === null ? "" : addDays(today, followDays),
    lastTouch: lastDays === null ? "" : addDays(today, lastDays),
    createdAt: addDays(today, -14),
    updatedAt: nowISO,
  });
  return [
    mk(1, "Alpha Supply", "Sample Person A", "Purchasing Manager", "contacted", -3, -10),
    mk(2, "Bravo Logistics", "Sample Person B", "Operations Director", "replied", 0, -4),
    mk(3, "Charlie Dental", "Sample Person C", "Office Manager", "meeting", 2, -2),
    mk(4, "Delta Fitness", "Sample Person D", "Owner", "new", 7, null),
    mk(5, "Echo Print Shop", "Sample Person E", "General Manager", "won", null, -1),
    mk(6, "Foxtrot Realty", "Sample Person F", "Broker", "lost", null, -9),
  ];
}

const text = (p) =>
  `${p.company} ${p.contact} ${p.role} ${p.email} ${p.phone} ${p.notes}`.toLowerCase();

// Free-text search across company, contact, role, email, phone and notes. Case-insensitive.
export const search = (list, q) => {
  const s = (q || "").trim().toLowerCase();
  if (!s) return list.slice();
  return list.filter((p) => text(p).includes(s));
};

export const byStage = (list, stage) => list.filter((p) => p.stage === stage);

export const isDue = (p, today) => {
  const st = followUpStatus(p.nextFollowUp, today);
  return st === "overdue" || st === "today";
};

const cmpText = (a, b) => {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
};

// followUp: soonest date first, prospects with no date last. recent: newest edit first. company: A to Z.
// Ties fall back to company A to Z so the order is stable. Never mutates the input.
export const sortBy = (list, key) => {
  const copy = list.slice();
  copy.sort((a, b) => {
    let r = 0;
    if (key === "followUp") {
      if (a.nextFollowUp && b.nextFollowUp) r = a.nextFollowUp < b.nextFollowUp ? -1 : a.nextFollowUp > b.nextFollowUp ? 1 : 0;
      else if (a.nextFollowUp) r = -1;
      else if (b.nextFollowUp) r = 1;
    } else if (key === "recent") {
      r = a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0;
    }
    return r || cmpText(a.company, b.company);
  });
  return copy;
};

// Count per stage, over the whole list (the chips always show full-list numbers).
export const stageCounts = (list) =>
  STAGES.reduce((acc, s) => {
    acc[s] = byStage(list, s).length;
    return acc;
  }, {});

export const dueCount = (list, today) => list.filter((p) => isDue(p, today)).length;
