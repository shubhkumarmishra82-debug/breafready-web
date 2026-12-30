// Try page: the glass lens and the free try
"use strict";

// ---------- the lens ----------
const desk = $("desk"), lens = $("lens"), words = [...desk.querySelectorAll("[data-label]")];
let current = null, hold = null;

// The larger copy of the message that is seen through the lens
const ZOOM = 1.16, text = desk.querySelector(".big"), copyText = el("p", { class: "big" });
copyText.append(...[...text.childNodes].map((n) => (n.nodeType === 3 ? n.cloneNode() : el("b", {}, n.textContent))));
lens.append(copyText);
const copies = [...copyText.querySelectorAll("b")];

// Moves the lens, and the copy the other way, so the same words stay in its middle
function put(x, y, w) {
  const h = lens.offsetHeight, a = desk.getBoundingClientRect(), t = text.getBoundingClientRect();
  lens.style.width = `${w}px`;
  lens.style.translate = `${x}px ${y}px`;
  copyText.style.width = `${t.width}px`;
  copyText.style.translate = `${(t.left - a.left - x - w / 2) * ZOOM + w / 2}px ${(t.top - a.top - y - h / 2) * ZOOM + h / 2}px`;
}

function explain(word) {
  if (word === current) return;
  current?.classList.remove("on", "ok");
  current = word;
  word.classList.add("on");
  word.classList.toggle("ok", word.dataset.label === "Confirmed");
  copies.forEach((c, i) => { c.className = words[i] === word ? word.className : ""; });
  $("verdict-tag").textContent = word.dataset.label;
  $("verdict-tag").className = `tag ${word.dataset.label}`;
  $("verdict-text").textContent = word.dataset.say;
}

// A phrase can break over two lines, so use its first line
const place = (word) => word.getClientRects()[0];

function moveTo(word) {
  const a = desk.getBoundingClientRect(), r = place(word);
  const w = Math.min(r.width * ZOOM + 48, a.width);
  put(Math.max(0, Math.min(a.width - w, r.left - a.left + r.width / 2 - w / 2)), r.top - a.top + r.height / 2 - lens.offsetHeight / 2, w);
  explain(word);
}

words.forEach((w) => { w.addEventListener("click", () => moveTo(w)); w.addEventListener("focus", () => moveTo(w)); });

lens.addEventListener("pointerdown", (e) => {
  const r = lens.getBoundingClientRect();
  hold = { x: e.clientX - r.left, y: e.clientY - r.top, desk: desk.getBoundingClientRect(), w: r.width, h: r.height, spots: words.map((w) => [w, place(w)]) };
  lens.setPointerCapture(e.pointerId);
  lens.classList.add("held");
});
lens.addEventListener("pointermove", (e) => {
  if (!hold) return;
  const x = Math.max(0, Math.min(hold.desk.width - hold.w, e.clientX - hold.desk.left - hold.x));
  const y = Math.max(0, Math.min(hold.desk.height - hold.h, e.clientY - hold.desk.top - hold.y));
  put(x, y, hold.w);
  const cx = hold.desk.left + x + hold.w / 2, cy = hold.desk.top + y + hold.h / 2;
  const far = (r) => Math.hypot(Math.max(r.left - cx, 0, cx - r.right), Math.max(r.top - cy, 0, cy - r.bottom));
  explain(hold.spots.reduce((a, b) => (far(b[1]) < far(a[1]) ? b : a))[0]);
});
const drop = () => { if (!hold) return; hold = null; lens.classList.remove("held"); moveTo(current); };
lens.addEventListener("pointerup", drop);
lens.addEventListener("pointercancel", drop);

const settle = () => { lens.classList.add("held"); moveTo(current || words[0]); requestAnimationFrame(() => lens.classList.remove("held")); };
settle();
document.fonts.ready.then(settle);
let wide = innerWidth;
addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; settle(); } });

// ---------- try it ----------
const SAMPLES = {
  bakery: "Hi, I need a modern website for my bakery quickly. It should show our cakes and take orders on WhatsApp. I will send photos. Budget is not big.",
  hinglish: "Bhai ek website chahiye meri dukaan ke liye, jaldi chahiye. Online payment bhi ho, login nahi chahiye. Budget 15000 rupees.",
  clear: "We need a 5 page website for our school by 15 January 2027. Blue and white theme. I will provide all the text and photos. No login needed. Contact form should go to my email. Budget is $400. 2 rounds of changes. We already have domain and hosting.",
};
document.querySelectorAll("[data-sample]").forEach((b) => b.addEventListener("click", () => { $("request").value = SAMPLES[b.dataset.sample]; $("try-form").requestSubmit(); }));

$("try-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("request").value;
  $("try-error").textContent = "";
  if (text.trim().length < 3) { $("try-error").textContent = "Write a few words about your website first."; $("request").focus(); return; }
  try {
    const d = await busy($("try-button"), "Reading...", () => api("POST", "/api/try", { text }));
    const n = (s) => d.points.filter((p) => p.status === s).length;
    const find = (id) => d.points.find((p) => p.id === id);
    store.set(text);
    $("result").replaceChildren(
      el("h3", {}, d.ask.length ? "Decide these next" : "Your brief is complete"),
      counts({ confirmed: n("Confirmed"), unclear: n("Unclear"), missing: n("Missing") }),
      d.ask.length ? el("ol", {}, d.ask.map((id) => el("li", {}, find(id).question))) : el("p", { class: "note" }, "You have covered every point we look for."),
      el("p", { class: "note" }, "Sign up to save your brief, answer these questions and share it. Your text comes with you."),
      el("div", { class: "actions" }, el("a", { class: "sui-btn sui-btn--primary", href: "/signup" }, "Continue with my brief")));
    if (innerWidth <= 860) $("result").scrollIntoView({ block: "start", behavior: "smooth" });
  } catch (err) { $("try-error").textContent = err.message; }
});
