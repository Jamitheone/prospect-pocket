// Prospect Pocket web. Same pure logic as the native app (lib/ is copied from src/ by build_web.sh),
// wrapped in a vanilla DOM UI with localStorage. No network, no accounts, no tracking. Offline only.
import { STAGES, STAGE_LABELS, search, isDue, sortBy, stageCounts, dueCount } from "./lib/model.js";
import {
  addProspect, updateProspect, deleteProspect, markFollowedUp,
  loadSamples, removeSamples, hasSamples, FOLLOW_UP_CHOICES, followUpDate,
} from "./lib/mutations.js";
import { todayISO, formatDate, followUpStatus } from "./lib/dates.js";
import { STORAGE_KEY, BACKUP_KEY, serialize, parseStored } from "./lib/storage.js";

const $ = (s) => document.querySelector(s);
const el = (t, props = {}, kids = []) => {
  const n = document.createElement(t);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "html") n.innerHTML = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) n.setAttribute(k, v);
  }
  for (const c of [].concat(kids)) if (c != null) n.append(c);
  return n;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// localStorage repo. On unreadable data we keep a backup copy and start empty, same contract as the app.
function load() {
  let raw = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch { return []; }
  const res = parseStored(raw);
  if ((res.status === "corrupt" || res.status === "newer") && raw) {
    try { localStorage.setItem(BACKUP_KEY, raw); } catch {}
  }
  return res.list;
}
function save(list) {
  try { localStorage.setItem(STORAGE_KEY, serialize(list)); } catch {}
}

const state = { list: load(), stage: "all", q: "", sort: "followUp" };
const today = () => todayISO();

function visible() {
  let out = search(state.list, state.q);
  if (state.stage === "due") out = out.filter((p) => isDue(p, today()));
  else if (state.stage !== "all") out = out.filter((p) => p.stage === state.stage);
  return sortBy(out, state.sort);
}

function renderChips() {
  const counts = stageCounts(state.list);
  const due = dueCount(state.list, today());
  const chips = [["all", "All", state.list.length], ["due", "Due", due]]
    .concat(STAGES.map((s) => [s, STAGE_LABELS[s], counts[s]]));
  const box = $("#chips");
  box.replaceChildren(...chips.map(([key, label, n]) =>
    el("button", {
      class: "chip" + (state.stage === key ? " on" : ""),
      onclick: () => { state.stage = key; render(); },
    }, [label, el("span", { class: "n" }, String(n))])));
}

function card(p) {
  const fs = followUpStatus(p.nextFollowUp, today());
  const meta = [];
  if (p.nextFollowUp) {
    const word = fs === "overdue" ? "Overdue " : fs === "today" ? "Due " : "Follow up ";
    meta.push(el("span", { class: "follow " + fs }, word + formatDate(p.nextFollowUp, today())));
  } else meta.push(el("span", {}, "No follow-up set"));
  if (p.lastTouch) meta.push(el("span", {}, "Last touch " + formatDate(p.lastTouch, today())));

  const links = [];
  if (p.phone) links.push(el("a", { href: "tel:" + encodeURIComponent(p.phone) }, "Call"));
  if (p.email) links.push(el("a", { href: "mailto:" + encodeURIComponent(p.email) }, "Email"));

  const badgeCls = "badge" + (p.stage === "won" ? " won" : p.stage === "lost" ? " lost" : "");
  return el("div", { class: "card" }, [
    el("div", { class: "top" }, [
      el("div", {}, [
        el("p", { class: "co" }, p.company),
        el("p", { class: "who" }, [p.contact, p.role].filter(Boolean).join(" . ") || "No contact yet"),
      ]),
      el("span", { class: badgeCls }, STAGE_LABELS[p.stage] || p.stage),
    ]),
    el("div", { class: "meta" }, meta),
    links.length ? el("div", { class: "links" }, links) : null,
    el("div", { class: "acts" }, [
      el("button", { class: "primary", onclick: () => doFollowUp(p) }, "Followed up"),
      el("button", { onclick: () => openForm(p) }, "Edit"),
      el("button", { class: "ghost", onclick: () => doDelete(p) }, "Delete"),
    ]),
  ]);
}

function render() {
  renderChips();
  const rows = visible();
  $("#count").textContent = rows.length + (rows.length === 1 ? " prospect" : " prospects");
  const list = $("#list");
  if (!state.list.length) {
    list.replaceChildren(el("div", { class: "empty" }, [
      el("h2", {}, "No prospects yet"),
      el("p", {}, "Add the companies you are chasing, or load a few samples to look around."),
      el("button", { class: "primary", onclick: () => { state.list = loadSamples(state.list); save(state.list); render(); } }, "Load sample data"),
    ]));
    return;
  }
  if (!rows.length) {
    list.replaceChildren(el("div", { class: "empty" }, [el("p", {}, "Nothing matches this filter.")]));
    return;
  }
  list.replaceChildren(...rows.map(card));
}

// Add / edit form
function openForm(p) {
  const editing = !!p;
  const v = p || { company: "", contact: "", role: "", phone: "", email: "", notes: "", stage: "new", nextFollowUp: "" };
  const form = $("#form");
  const field = (name, label, type = "text", val = "") => {
    const input = type === "textarea"
      ? el("textarea", { id: "f_" + name, maxlength: name === "notes" ? "2000" : "120" })
      : el("input", { id: "f_" + name, type, value: val });
    if (type === "textarea") input.value = val;
    return el("div", {}, [el("label", { for: "f_" + name }, label), input, el("div", { class: "err", id: "e_" + name })]);
  };
  const stageSel = el("select", { id: "f_stage" }, STAGES.map((s) =>
    el("option", { value: s, ...(s === v.stage ? { selected: "" } : {}) }, STAGE_LABELS[s])));

  const dateInput = el("input", { id: "f_nextFollowUp", type: "date", value: v.nextFollowUp || "" });
  const quick = el("div", { class: "quick" }, FOLLOW_UP_CHOICES.map((c) =>
    el("button", { type: "button", onclick: () => { dateInput.value = followUpDate(today(), c.days); } }, c.label)));

  form.replaceChildren(
    el("h2", {}, editing ? "Edit prospect" : "Add prospect"),
    field("company", "Company", "text", v.company),
    field("contact", "Contact", "text", v.contact),
    field("role", "Role", "text", v.role),
    field("phone", "Phone", "tel", v.phone),
    field("email", "Email", "email", v.email),
    el("div", {}, [el("label", { for: "f_stage" }, "Stage"), stageSel, el("div", { class: "err", id: "e_stage" })]),
    el("div", {}, [el("label", { for: "f_nextFollowUp" }, "Next follow-up"), dateInput, quick, el("div", { class: "err", id: "e_nextFollowUp" })]),
    field("notes", "Notes", "textarea", v.notes),
    el("div", { class: "err", id: "e_general" }),
    el("div", { class: "foot" }, [
      el("button", { type: "button", class: "ghost", onclick: () => $("#formDlg").close() }, "Cancel"),
      el("button", { type: "button", class: "primary", onclick: () => submitForm(editing ? v.id : null) }, "Save"),
    ]),
  );
  $("#formDlg").showModal();
}

function readForm() {
  const g = (n) => $("#f_" + n) ? $("#f_" + n).value : "";
  return { company: g("company"), contact: g("contact"), role: g("role"), phone: g("phone"),
    email: g("email"), notes: g("notes"), stage: g("stage"), nextFollowUp: g("nextFollowUp") };
}
function showErrors(errors) {
  for (const k of ["company", "contact", "role", "phone", "email", "stage", "nextFollowUp", "general"]) {
    const n = $("#e_" + k); if (n) n.textContent = errors[k] || "";
  }
}
function submitForm(id) {
  const input = readForm();
  const res = id ? updateProspect(state.list, id, input) : addProspect(state.list, input);
  if (!res.ok) { showErrors(res.errors || {}); return; }
  state.list = res.list; save(state.list);
  $("#formDlg").close(); render();
}

function doDelete(p) {
  if (!confirm('Delete "' + p.company + '"? This cannot be undone.')) return;
  const res = deleteProspect(state.list, p.id);
  if (res.ok) { state.list = res.list; save(state.list); render(); }
}

function doFollowUp(p) {
  const res = markFollowedUp(state.list, p.id, { nextFollowUp: followUpDate(today(), 7) });
  if (res.ok) { state.list = res.list; save(state.list); render(); }
}

// Menu
function openMenu() {
  const body = $("#menuBody");
  const samples = hasSamples(state.list);
  body.replaceChildren(
    el("h2", {}, "Prospect Pocket"),
    el("p", { class: "tagline", style: "margin:0 0 14px" },
      "Everything you type stays on this device. No account, no network, no tracking. There is no cloud backup, so a new device starts empty."),
    el("button", { style: "width:100%;margin-bottom:8px",
      onclick: () => { state.list = samples ? removeSamples(state.list) : loadSamples(state.list); save(state.list); $("#menuDlg").close(); render(); } },
      samples ? "Remove sample data" : "Load sample data"),
    el("button", { class: "ghost", style: "width:100%;margin-bottom:8px;color:var(--due)",
      onclick: () => {
        if (!confirm("Delete every prospect? This cannot be undone.")) return;
        state.list = []; save(state.list); $("#menuDlg").close(); render();
      } }, "Clear all data"),
    el("p", { class: "menu" }, "Prospect Pocket is an unofficial, independent tool. It uses no third-party logos or brand marks."),
    el("div", { class: "foot", style: "margin-top:10px" }, [
      el("button", { class: "primary", style: "width:100%", onclick: () => $("#menuDlg").close() }, "Done"),
    ]),
  );
  $("#menuDlg").showModal();
}

$("#search").addEventListener("input", (e) => { state.q = e.target.value; render(); });
$("#sort").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
$("#addBtn").addEventListener("click", () => openForm(null));
$("#menuBtn").addEventListener("click", openMenu);
for (const d of [$("#formDlg"), $("#menuDlg")]) d.addEventListener("click", (e) => { if (e.target === d) d.close(); });

render();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
