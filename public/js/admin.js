// Admin page. The server refuses everyone who is not the admin; this file only shows the data.
"use strict";

const view = { tab: "requests", q: "", page: 1, user: null, total: null };

async function drawNumbers() {
  const o = await api("GET", "/api/admin/overview");
  for (const k of ["users", "requests", "today", "links"]) $(`n-${k}`).textContent = o[k].toLocaleString("en-IN");
  if (view.total !== null && o.requests > view.total) { toast(`${plural(o.requests - view.total, "new request")}`); if (view.tab === "requests" && view.page === 1) drawTable(); }
  view.total = o.requests;
}

const cell = (short, ...c) => el("td", short ? { class: "short" } : {}, ...c);

async function drawTable() {
  const asked = JSON.stringify(view);
  const params = new URLSearchParams({ q: view.q, page: view.page });
  if (view.user && view.tab === "requests") params.set("user_id", view.user.id);
  const d = await api("GET", `/api/admin/${view.tab}?${params}`);
  if (JSON.stringify({ ...view, total: 0 }) !== JSON.stringify({ ...JSON.parse(asked), total: 0 })) return; // an older answer came late
  const heads = view.tab === "requests" ? ["Request", "User", "Result", "Question page", "Received"] : ["User", "Requests", "Joined", "Last request", ""];
  $("head").replaceChildren(el("tr", {}, heads.map((h) => el("th", { scope: "col" }, h))));
  $("rows").replaceChildren(...d.rows.map((r) => view.tab === "requests"
    ? el("tr", {}, cell(0, el("button", { class: "plain", type: "button", onclick: () => open(r.id) }, r.title)), cell(1, r.username), cell(1, counts(r.counts)), cell(1, r.has_link ? "Created" : "Not yet"), cell(1, time(r.created_at)))
    : el("tr", {}, cell(0, el("button", { class: "plain", type: "button", onclick: () => { view.user = r; pick("requests", true); } }, r.username), r.is_admin ? " (admin)" : r.blocked ? " (blocked)" : ""), cell(1, plural(r.requests, "request")), cell(1, `Joined ${day(r.created_at)}`), cell(1, r.last ? `Last ${time(r.last)}` : "No requests yet"),
      cell(1, r.is_admin ? "" : blockButton(r)))));
  $("nothing").hidden = !!d.rows.length;
  $("nothing").textContent = view.q || view.user ? "Nothing matches this search." : "Nothing here yet. Requests appear as soon as a user creates a brief.";
  $("page-note").textContent = `${d.total.toLocaleString("en-IN")} in total. Page ${view.page} of ${d.pages}.`;
  $("back").disabled = view.page <= 1;
  $("forward").disabled = view.page >= d.pages;
  $("only").hidden = !(view.user && view.tab === "requests");
  $("only").textContent = view.user ? `Only ${view.user.username}. Show all` : "";
}

function blockButton(r) {
  const act = async () => { await api("POST", `/api/admin/users/${r.id}/block`, { blocked: !r.blocked }); toast(r.blocked ? `${r.username} can sign in again` : `${r.username} is blocked and signed out`); drawTable(); };
  const b = el("button", { class: `plain${r.blocked ? "" : " danger"}`, type: "button" }, r.blocked ? "Unblock" : "Block");
  if (r.blocked) b.addEventListener("click", () => act().catch((e) => toast(e.message)));
  else twice(b, "Press again to block", act);
  return b;
}

async function open(id) {
  try {
    const p = await api("GET", `/api/admin/requests/${id}`);
    const by = (s) => p.points.filter((x) => x.status === s);
    const list = (s) => by(s).length ? [el("h3", { class: `tag-${s}` }, `${s} (${by(s).length})`), el("ul", { class: "answers" }, by(s).map((x) => el("li", {}, x.title, el("span", {}, x.value || x.question || ""))))] : [];
    $("detail").replaceChildren(
      el("header", {}, el("div", {}, el("h2", {}, `Request from ${p.username}`), el("p", { class: "note" }, `Received ${time(p.created_at)}`)), el("button", { class: "sui-btn sui-glass", type: "button", autofocus: true, onclick: () => $("detail").close() }, "Close")),
      el("h3", {}, "What they want"), el("p", { class: "original" }, marked(p.text, p.points)),
      ...(p.history.length ? [el("h3", {}, "Their answers"), el("ul", { class: "answers" }, p.history.map((h) => el("li", {}, h.answer, el("span", {}, `${h.title}, ${time(h.at)}`))))] : []),
      ...list("Confirmed"), ...list("Unclear"), ...list("Missing"),
      twice(el("button", { class: "plain danger", type: "button" }, "Delete this request"), "Press again to delete it for the user too", async () => { await api("DELETE", `/api/admin/requests/${id}`); $("detail").close(); view.total = null; toast("Deleted"); drawTable(); drawNumbers(); }));
    $("detail").showModal();
    $("detail").scrollTop = 0;
  } catch (err) { toast(err.message); }
}

function pick(tab, keepUser) {
  if (!keepUser) view.user = null;
  Object.assign(view, { tab, page: 1, q: "" });
  $("search").value = "";
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === tab));
  $("search").placeholder = tab === "requests" ? "Search messages or usernames" : "Search usernames";
  refresh();
}
const refresh = () => drawTable().catch((e) => toast(e.message));

document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => pick(b.dataset.tab)));
$("search").addEventListener("input", () => { clearTimeout(view.wait); const w = setTimeout(() => { view.q = $("search").value; view.page = 1; refresh(); }, 250); Object.defineProperty(view, "wait", { value: w, enumerable: false, writable: true, configurable: true }); });
$("back").addEventListener("click", () => { view.page--; refresh(); });
$("forward").addEventListener("click", () => { view.page++; refresh(); });
$("only").addEventListener("click", () => pick("requests"));
$("detail").addEventListener("click", (e) => { if (e.target === $("detail")) { const r = $("detail").getBoundingClientRect(); if (e.clientX < r.left || e.clientY < r.top || e.clientY > r.bottom || e.clientX > r.right) $("detail").close(); } });

api("GET", "/api/me").then((me) => {
  if (!me.is_admin) return location.replace("/app");
  document.body.hidden = false;
  drawNumbers().catch((e) => toast(e.message));
  refresh();
  setInterval(() => { if (!document.hidden) drawNumbers().catch(() => {}); }, 15000);
}).catch((e) => { if (e.status !== 401) { document.body.hidden = false; toast(e.message); } });
