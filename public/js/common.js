// Small helpers used by every page
"use strict";

const $ = (id) => document.getElementById(id);

// Builds an element. Text is always added as text, never as HTML, so a pasted message cannot run code.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? "" : v);
  }
  node.append(...children.flat().filter((c) => c != null && c !== "" && c !== false));
  return node;
}

async function api(method, url, body) {
  let res;
  try {
    res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Could not reach the server. Check your internet and try again.");
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  if (res.status === 401 && document.body.dataset.private !== undefined) location.replace(`/login?next=${encodeURIComponent(location.pathname)}`);
  const err = new Error(typeof data.detail === "string" ? data.detail : "Something in the form is not valid. Please check it.");
  err.status = res.status;
  throw err;
}

function toast(message) {
  const t = $("toast");
  t.textContent = message;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 3500);
}

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const box = el("textarea", {}, text);
    document.body.append(box);
    box.select();
    document.execCommand("copy");
    box.remove();
  }
  toast(done);
}

// A button that must be pressed twice, for things that cannot be undone
function twice(button, sure, action) {
  const normal = button.textContent;
  button.addEventListener("click", async () => {
    if (button.dataset.sure !== "yes") {
      button.dataset.sure = "yes";
      button.textContent = sure;
      setTimeout(() => { button.dataset.sure = ""; button.textContent = normal; }, 5000);
      return;
    }
    try { await action(); } catch (err) { toast(err.message); }
  });
  return button;
}

async function busy(button, words, action) {
  const normal = button.textContent;
  button.disabled = true;
  button.textContent = words;
  try { return await action(); } finally { button.disabled = false; button.textContent = normal; }
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const day = (t) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const time = (t) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const counts = (c) => el("span", { class: "counts" }, el("span", { class: "n-yes" }, `${c.confirmed} confirmed`), el("span", { class: "n-maybe" }, `${c.unclear} unclear`), el("span", { class: "n-no" }, `${c.missing} missing`));

// The client's message with the found words marked
function marked(text, points, onclick) {
  const out = [];
  let at = 0;
  for (const p of points.filter((x) => x.start != null && x.status !== "Missing").sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (p.start < at) continue;
    out.push(text.slice(at, p.start), el("mark", { class: p.status, "data-id": p.id, title: `${p.title}: ${p.status}`, onclick: () => onclick?.(p.id) }, text.slice(p.start, p.end)));
    at = p.end;
  }
  out.push(text.slice(at));
  return out;
}

const DRAFT = "briefready-draft";
const store = {
  get() { try { return sessionStorage.getItem(DRAFT) || ""; } catch { return ""; } },
  set(v) { try { v ? sessionStorage.setItem(DRAFT, v) : sessionStorage.removeItem(DRAFT); } catch { /* storage is off */ } },
};

$("sign-out")?.addEventListener("click", async () => {
  try { await api("POST", "/api/logout"); store.set(""); location.href = "/"; } catch (err) { toast(err.message); }
});
