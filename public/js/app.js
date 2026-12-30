// BriefReady: the project page.
// The server decides labels and order. This file shows them and collects edits.
// common.js has the small helpers: el, api, toast, copy, twice, busy.
"use strict";

const state = { id: "", title: "", text: "", points: [], ask: [], later: [], range: null, client: "", until: "", history: [], ai: "", editing: "", briefEdited: false, rate: "" };

const byId = (id) => state.points.find((p) => p.id === id);
const clone = () => state.points.map((p) => ({ ...p }));

function take(d) {
  Object.assign(state, { id: d.id, title: d.title, text: d.text, points: d.points.map((p) => ({ ...p, title: p.title.replace(" from the client", "") })), ask: d.ask, later: d.later, range: d.range, history: d.history, client: d.client_token, until: d.link_until, ai: d.ai });
}

// Sends edited points to the server, which checks them again before they are shown.
async function save(points) {
  take(await api("PUT", `/api/projects/${state.id}`, { points }));
  draw();
}

// ---------- drawing ----------
function show(id, scrollToPoint) {
  document.querySelectorAll(".on").forEach((n) => n.classList.remove("on"));
  const card = document.querySelector(`.point[data-id="${CSS.escape(id)}"]`);
  const mark = document.querySelector(`mark[data-id="${CSS.escape(id)}"]`);
  card?.classList.add("on");
  mark?.classList.add("on");
  go(scrollToPoint ? "points" : "message");
  (scrollToPoint ? card : mark)?.scrollIntoView({ block: scrollToPoint ? "center" : "nearest", behavior: "smooth" });
}

function proof(p) {
  if (p.source === "client_answer") return `Your answer: \u201c${p.quote}\u201d`;
  if (p.source === "freelancer") return "Added by hand. Answer it on the question page to confirm it.";
  if (p.quote) return el("button", { type: "button", class: "plain", onclick: () => show(p.id) }, `You wrote: \u201c${p.quote}\u201d`);
  return "Not mentioned yet.";
}

function editor(p) {
  const field = (name, label, value, tag = "input") => {
    const input = el(tag, { id: `edit-${name}`, maxlength: name === "quote" ? 600 : 300, ...(tag === "input" ? { value } : {}) });
    if (tag === "textarea") input.value = value;
    return [el("label", { for: `edit-${name}` }, label), input];
  };
  const status = el("select", { id: "edit-status" }, ...["Confirmed", "Unclear", "Missing"].map((s) => el("option", { value: s, selected: s === p.status }, s)));
  const error = el("p", { class: "error", "aria-live": "polite" });
  const mine = p.source === "freelancer";
  const form = el("form", { class: "edit", onsubmit: async (e) => {
    e.preventDefault();
    const get = (n) => $(`edit-${n}`)?.value.trim() ?? "";
    if (!get("title")) return void (error.textContent = "Give this detail a name.");
    const wanted = mine ? "Unclear" : status.value;
    const quote = mine ? "" : get("quote");
    const points = clone();
    const q = points.find((x) => x.id === p.id);
    Object.assign(q, { title: get("title"), value: get("value"), question: get("question"), quote, status: wanted, source: mine ? "freelancer" : quote ? "request" : "none" });
    try {
      state.editing = "";
      await save(points);
      const now = byId(p.id);
      if (wanted === "Confirmed" && now?.status !== "Confirmed") toast("Not marked Confirmed, because those words are not in your text.");
      else toast("Saved");
    } catch (err) {
      state.editing = p.id;
      error.textContent = err.message;
    }
  } },
    ...field("title", "Name", p.title), ...field("value", "Detail", p.value, "textarea"),
    ...(mine ? [] : [el("label", { for: "edit-status" }, "Label"), status, ...field("quote", "Your words (copied from your text)", p.quote),
      el("button", { type: "button", class: "plain", onclick: () => { const s = String(getSelection()).trim(); s ? ($("edit-quote").value = s) : toast("First select some words in your text."); }, onmousedown: (e) => e.preventDefault() }, "Use selected words")]),
    ...field("question", "Question to answer", p.question), error,
    el("div", { class: "actions" }, el("button", { class: "sui-btn sui-btn--primary", type: "submit" }, "Save"), el("button", { type: "button", class: "plain", onclick: () => { state.editing = ""; draw(); } }, "Cancel")));
  return form;
}

function drawPoints() {
  const n = (s) => state.points.filter((p) => p.status === s).length;
  $("totals").replaceChildren(counts({ confirmed: n("Confirmed"), unclear: n("Unclear"), missing: n("Missing") }));
  const order = { Confirmed: 0, Unclear: 1, Missing: 2 };
  $("points").replaceChildren(...[...state.points].sort((a, b) => order[a.status] - order[b.status]).map((p) => el("article", { class: "point", "data-id": p.id },
    el("div", { class: "top" }, el("h3", {}, p.title), el("span", { class: `tag ${p.status}` }, p.status)),
    el("p", { class: "value" }, p.value || (p.status === "Confirmed" ? "" : "To be confirmed")),
    el("div", { class: "foot" }, el("p", { class: "proof" }, proof(p)), state.editing === p.id || p.source === "client_answer" ? null : el("div", { class: "acts" },
      el("button", { type: "button", class: "plain", "aria-label": `Edit ${p.title}`, onclick: () => { state.editing = p.id; draw(); $("edit-title").focus(); } }, "Edit"),
      el("button", { type: "button", class: "plain", "aria-label": `Remove ${p.title}`, onclick: () => save(state.points.filter((x) => x.id !== p.id)).then(() => toast("Removed")).catch((e) => toast(e.message)) }, "Remove"))), state.editing === p.id ? editor(p) : null)));
}

const hours = (n) => plural(n, "hour");

function hourInput(p, side) {
  const key = `${side}_hours`;
  return el("input", { id: `${p.id}-${side}`, type: "number", min: 0, max: 2000, step: 0.5, inputmode: "decimal", value: p[key] ?? "", placeholder: "hours", onchange: async (e) => {
    const n = e.target.value === "" ? null : Number(e.target.value);
    if (n !== null && !(n >= 0 && n <= 2000)) return toast("Hours must be between 0 and 2000.");
    const points = clone();
    points.find((x) => x.id === p.id)[key] = n;
    try { await save(points); } catch (err) { toast(err.message); }
  } });
}

function drawQuestions() {
  const most = Math.max(1, ...state.ask.map(byId).flatMap((p) => [p.small_hours || 0, p.big_hours || 0]));
  $("questions").replaceChildren(...state.ask.map(byId).map((p) => {
    const both = p.small_hours != null && p.big_hours != null;
    const why = both ? `${hours(Math.abs(p.big_hours - p.small_hours))} difference between the two choices` : p.always ? "Every project needs this" : p.small && p.big ? "Working hours, if you know them, show how much this choice changes the project" : "";
    const from = Math.min(p.small_hours, p.big_hours), to = Math.max(p.small_hours, p.big_hours);
    const bar = both ? el("div", { class: "gap", "aria-hidden": "true" }, el("i")) : null;
    if (bar) { bar.firstChild.style.left = `${(from / most) * 100}%`; bar.firstChild.style.width = `${((to - from) / most) * 100}%`; }
    return el("li", {}, el("p", { class: "q" }, p.question), bar, why ? el("p", { class: both ? "why risk" : "why" }, why) : null,
      state.client ? el("p", { class: "why" }, p.sent ? "On the question page" : "Not on the question page yet") : null,
      p.small && p.big ? el("div", { class: "hours" }, el("label", { for: `${p.id}-small` }, p.small), hourInput(p, "small"), el("label", { for: `${p.id}-big` }, p.big), hourInput(p, "big")) : null);
  }));
  $("later-box").hidden = !state.later.length;
  $("later").replaceChildren(...state.later.map(byId).map((p) => el("li", {}, p.question)));
  $("copy-questions").hidden = !state.ask.length;

  const r = state.range;
  const box = $("range");
  box.replaceChildren();
  if (!state.ask.length) box.append(el("p", {}, "Everything is decided. Read your brief once more, then share it."));
  if (!r?.points) {
    if (state.ask.length) box.append(el("p", { class: "note" }, "Hours are optional. With them, the biggest decision moves to the top."));
    return;
  }
  box.append(el("p", { class: "note" }, "Size of the parts you gave hours for"), el("p", { class: "size" }, r.low === r.high ? hours(r.low) : `${r.low} to ${r.high} hours`));
  const rate = Number(state.rate);
  const money = (h) => "\u20b9" + Math.round(h * rate).toLocaleString("en-IN");
  if (rate > 0) box.append(el("p", {}, r.low === r.high ? money(r.low) : `${money(r.low)} to ${money(r.high)}`));
  box.append(el("div", { class: "rate" }, el("label", { for: "rate" }, "Rate per hour in \u20b9"), el("input", { id: "rate", type: "number", min: 0, value: state.rate, onchange: (e) => { state.rate = e.target.value; drawQuestions(); } })));
}

function briefText() {
  const pick = (s) => state.points.filter((p) => p.status === s);
  const sure = pick("Confirmed").filter((p) => p.kind !== "excluded");
  const out = pick("Confirmed").filter((p) => p.kind === "excluded");
  const open = [...pick("Unclear"), ...pick("Missing")];
  const list = (items, fn) => (items.length ? items.map(fn).join("\n") : "- None yet");
  const parts = ["PROJECT BRIEF (DRAFT)", "", "Confirmed", list(sure, (p) => `- ${p.title}: ${p.value || p.quote}`)];
  if (out.length) parts.push("", "Not included", list(out, (p) => `- ${p.title.replace(/^Not needed: /, "")}`));
  parts.push("", "To be confirmed", list(open, (p) => `- ${p.title}: To be confirmed${p.source === "freelancer" ? ` (suggested: ${p.value || p.title})` : p.quote ? ` (from your text: "${p.quote}")` : ""}`));
  parts.push("", "Deliverables checklist (confirmed only)", list(sure.filter((p) => p.kind === "feature" || ["build", "pages"].includes(p.field)), (p) => `[ ] ${p.title}: ${p.value || p.quote}`));
  parts.push("", "This is a working summary, not a contract.");
  return parts.join("\n");
}

function questionText() {
  const lines = state.ask.map(byId).map((p, i) => `${i + 1}. ${p.question}${p.small && p.big ? `\n   (a) ${p.small}\n   (b) ${p.big}` : ""}`);
  return `Open questions for our website:\n\n${lines.join("\n")}`;
}

function drawLink() {
  $("link-box").hidden = !state.client;
  $("no-link").hidden = !!state.client;
  $("make-link").hidden = !!state.client || !state.ask.length;
  if (!state.client) return;
  const open = state.points.filter((p) => p.sent && p.status !== "Confirmed" && p.question).length;
  $("next").hidden = open >= 5 || ![...state.ask, ...state.later].some((id) => !byId(id).sent);
  $("client-link").value = $("open-link").href = `${location.origin}/c/${state.client}`;
  $("link-note").textContent = `Works until ${day(state.until)}. Hours are not shown there.`;
  $("history").replaceChildren(...state.history.map((h) => el("li", {}, h.answer, el("span", {}, `${h.title}, ${time(h.at)}`))));
}

function draw() {
  const focus = document.activeElement?.id;
  $("home").hidden = true;
  $("work").hidden = false;
  document.body.classList.add("project");
  document.body.dataset.part ||= "points";
  document.title = `${state.title} | BriefReady`;
  $("title").textContent = state.title;
  $("original").replaceChildren(...marked(state.text, state.points, (id) => show(id, true)));
  $("retry-ai").hidden = state.ai !== "failed";
  drawPoints();
  drawQuestions();
  drawLink();
  if (!state.briefEdited) $("brief-text").value = briefText();
  if (focus) $(focus)?.focus({ preventScroll: true });
}

function go(part) {
  document.body.dataset.part = part;
  document.querySelectorAll("[data-go]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.go === part));
}
document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => { go(b.dataset.go); scrollTo(0, 0); }));

// ---------- the AI step runs after the first result is already on the screen ----------
const SAY = { off: "Every detail is checked against your own words.", used: "Your brief is ready. Every detail was checked against your own words.", failed: "Your brief is ready. The extra AI check did not run this time." };

async function runAI() {
  $("retry-ai").hidden = true;
  $("notice").textContent = "Ready. AI is looking for anything we missed...";
  const id = state.id;
  try {
    const d = await api("POST", `/api/projects/${id}/ai`);
    if (state.id !== id) return;
    take(d);
    $("notice").textContent = SAY[d.ai] + (d.added ? ` It added ${plural(d.added, "detail")}.` : "") + (d.rejected ? ` ${plural(d.rejected, "suggestion")} removed, because the words were not in your text.` : "");
  } catch {
    state.ai = "failed";
    $("notice").textContent = SAY.failed;
  }
  if (!state.editing) draw(); // an open form is not closed; the new points show after it is saved
}
$("retry-ai").addEventListener("click", runAI);

function showProject(d) {
  Object.assign(state, { editing: "", briefEdited: false });
  take(d);
  go("points");
  draw();
  scrollTo(0, 0);
  $("notice").textContent = SAY[d.ai] || "";
  if (d.ai === "waiting") runAI();
}

// ---------- list and new request ----------
async function showHome() {
  $("home").hidden = false;
  $("work").hidden = true;
  $("request").value = store.get();
  $("request").dispatchEvent(new Event("input"));
  const rows = await api("GET", "/api/projects");
  $("none").hidden = !!rows.length;
  $("none").textContent = "Your briefs appear here.";
  $("projects").replaceChildren(...rows.map((r) => el("li", {}, el("a", { href: `/app/${r.id}` }, el("b", {}, r.title), counts(r.counts), el("span", { class: "note" }, r.counts.answers ? `${plural(r.counts.answers, "answer")}, ${time(r.updated_at)}` : r.has_link ? `Waiting for answers, ${time(r.updated_at)}` : time(r.updated_at))))));
}

$("request").addEventListener("input", () => { $("count").textContent = `${$("request").value.length.toLocaleString("en-IN")} of 8,000 characters`; $("paste-error").textContent = ""; store.set($("request").value); });

$("paste-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("request").value;
  if (text.trim().length < 3) { $("paste-error").textContent = "Write a few words about your website first."; $("request").focus(); return; }
  try {
    const d = await busy($("analyse"), "Creating your brief...", () => api("POST", "/api/projects", { text }));
    store.set("");
    history.pushState(null, "", `/app/${d.id}`);
    showProject(d);
  } catch (err) { $("paste-error").textContent = err.message; }
});

$("leave").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!$("leave-pass").value) return $("leave-pass").focus();
  try { await api("DELETE", "/api/me", { username: "", password: $("leave-pass").value }); location.href = "/"; } catch (err) { toast(err.message); }
});

// ---------- one project ----------
$("add-point").addEventListener("click", async () => {
  const id = `mine_${Date.now()}`;
  const points = clone();
  points.push({ id, field: "extra", title: "New detail", status: "Unclear", quote: "", value: "", question: "", small: "", big: "", source: "freelancer", kind: "feature", weight: 50 });
  try { state.editing = id; await save(points); $("edit-title").select(); } catch (err) { state.editing = ""; toast(err.message); }
});

async function link(done) {
  try { take(await api("POST", `/api/projects/${state.id}/link`)); draw(); toast(done); } catch (err) { toast(err.message); }
}
$("make-link").addEventListener("click", async () => { await busy($("make-link"), "Preparing...", () => link("Your question page is ready")); go("send"); $("link-part").scrollIntoView({ block: "center", behavior: "smooth" }); });
$("next").addEventListener("click", () => link("Added to the same question page."));

async function load(quiet) {
  const d = await api("GET", `/api/projects/${state.id}`);
  const more = d.history.length > state.history.length;
  if (more || !quiet) { take(d); draw(); }
  if (more) toast("New answers received");
  else if (!quiet) toast("No new answers yet");
}
$("refresh").addEventListener("click", () => load().catch((e) => toast(e.message)));
setInterval(() => { if (state.client && !state.editing && !document.hidden && !document.activeElement?.matches("input, textarea, select")) load(true).catch(() => {}); }, 15000);

twice($("delete-project"), "Press again to delete for good", async () => { await api("DELETE", `/api/projects/${state.id}`); location.href = "/app"; });
$("copy-questions").addEventListener("click", () => copy(questionText(), "Questions copied"));
$("copy-link").addEventListener("click", () => copy($("client-link").value, "Link copied"));
$("copy-brief").addEventListener("click", () => copy($("brief-text").value, "Brief copied"));
$("brief-text").addEventListener("input", () => { state.briefEdited = true; });
$("rebuild").addEventListener("click", () => { state.briefEdited = false; $("brief-text").value = briefText(); toast("Brief rebuilt"); });

// ---------- start ----------
addEventListener("popstate", () => location.reload());
(async () => {
  const id = location.pathname.split("/")[2];
  try {
    const [me, d] = await Promise.all([api("GET", "/api/me"), id ? api("GET", `/api/projects/${id}`) : null]);
    $("who").textContent = me.username;
    $("admin-link").hidden = !me.is_admin;
    document.body.hidden = false;
    if (d) showProject(d);
    else await showHome();
  } catch (err) {
    if (err.status === 401) return;
    document.body.hidden = false;
    if (id) { history.replaceState(null, "", "/app"); await showHome().catch(() => {}); }
    toast(err.message);
  }
})();
