// Prospect Pocket: the storage format. Pure. Turns the saved string into a safe list and back.
// Versioned key + versioned payload, so a later release can migrate instead of guessing.
import { STAGES, LIMITS } from "./model.js";
import { isValidISODate } from "./dates.js";

export const SCHEMA_VERSION = 1;
export const STORAGE_KEY = "prospectpocket.data.v1";
export const BACKUP_KEY = "prospectpocket.backup";

export function serialize(list) {
  return JSON.stringify({ version: SCHEMA_VERSION, prospects: list });
}

const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const date = (v) => (isValidISODate(v) ? v : "");

// Rebuild one record from untrusted stored data. Returns null when it cannot be a prospect (no company name).
// Everything else is coerced to a safe value instead of crashing the screen later.
export function sanitizeRecord(r) {
  if (!isObj(r)) return null;
  const company = clean(r.company, LIMITS.company);
  if (!company) return null;
  return {
    id: typeof r.id === "string" && r.id ? r.id : "",
    company,
    contact: clean(r.contact, LIMITS.contact),
    role: clean(r.role, LIMITS.role),
    phone: clean(r.phone, LIMITS.phone),
    email: clean(r.email, LIMITS.email),
    notes: clean(r.notes, LIMITS.notes),
    stage: STAGES.includes(r.stage) ? r.stage : "new",
    nextFollowUp: date(r.nextFollowUp),
    lastTouch: date(r.lastTouch),
    createdAt: date(r.createdAt),
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : "",
  };
}

// parseStored(raw) -> { status, list, dropped }
//   empty    nothing saved yet (first run)
//   ok       read cleanly
//   repaired some records were unusable and dropped, the rest kept (dropped > 0)
//   corrupt  not JSON, or not the expected shape: start empty (the caller keeps a backup copy of raw)
//   newer    written by a newer version of the app than this one: start empty, caller keeps a backup copy
export function parseStored(raw) {
  if (raw === null || raw === undefined || raw === "") return { status: "empty", list: [], dropped: 0 };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { status: "corrupt", list: [], dropped: 0 };
  }
  if (!isObj(data) || !Array.isArray(data.prospects)) return { status: "corrupt", list: [], dropped: 0 };
  if (typeof data.version !== "number") return { status: "corrupt", list: [], dropped: 0 };
  if (data.version > SCHEMA_VERSION) return { status: "newer", list: [], dropped: 0 };

  const seen = new Set();
  const list = [];
  let dropped = 0;
  for (const item of data.prospects) {
    const rec = sanitizeRecord(item);
    if (!rec) {
      dropped++;
      continue;
    }
    // missing or duplicate ids would break list keys and edits: give those records a fresh unique id
    let id = rec.id;
    for (let n = list.length + 1; !id || seen.has(id); n++) id = `p${n}-${seen.size}`;
    seen.add(id);
    list.push({ ...rec, id });
  }
  return { status: dropped > 0 ? "repaired" : "ok", list, dropped };
}
