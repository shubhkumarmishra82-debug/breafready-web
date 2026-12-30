// The client's page: one question at a time, then the brief to agree to.
import { $, $$, api, brandFrom, clock, el, fill, paper, picture, sealed, slide, toast } from "./common.js";

const key = location.hash.slice(1), main = $("#main");
let data, cards = {}, sending = false;
addEventListener("hashchange", () => location.reload());

const both = d => d.agreed.client && d.agreed.freelancer;

function send(work, button) {
  if (sending) return;
  sending = true;
  if (button) button.disabled = true;
  work().then(fresh => { const seal = both(fresh) && !both(data); data = fresh; slide(draw); if (seal) sealed(data.versions[0].number); }).catch(e => { toast(e.message); if (button) button.disabled = false; if (e.status === 409) refresh(); }).finally(() => { sending = false; });
}
async function refresh() { try { data = await api("/client", { key }); draw(); } catch (e) { lost(e); } }

// The same person always sees the same order, but neither side is always first
const flip = id => [...key.slice(0, 6) + id].reduce((n, c) => n + c.charCodeAt(0), 0) % 2 === 1;

function question(q) {
  const brand = brandFrom(data.kind), card = cards[q.id];
  let choice = "", kind = "";
  const save = el("button.btn.main", { disabled: true, onclick: () => send(() => api("/client/answer", { key, method: "POST", body: { id: q.id, choice: kind === "typed" ? "" : choice, text: kind === "typed" ? box.value : "" } }), save) }, "Save and continue");
  const box = q.ask === "date" ? el("input.field", { id: "typed", type: "date", min: new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) }) : el("textarea.field", { id: "typed", rows: q.ask === "budget" ? 1 : 3, maxlength: "600", placeholder: q.ask === "budget" ? "For example ₹10,000" : "" });
  const typed = el("div.typed", {}, el("label", { for: "typed" }, { date: "Date", budget: "Amount", picture: "Tell us in your own words" }[q.ask] || "Your answer"), box);
  box.addEventListener("input", () => { choice = ""; kind = "typed"; mark(); });
  function mark() {
    $$("[data-choice]").forEach(b => b.setAttribute("aria-pressed", String(kind !== "typed" ? b.dataset.choice === choice : b.dataset.choice === "own")));
    save.disabled = kind === "typed" ? !box.value.trim() : !choice;
  }
  const pick = c => () => { choice = c; kind = "tap"; if (q.ask === "picture") typed.hidden = true; mark(); };
  const other = (c, text) => el("button.btn", { type: "button", "data-choice": c, "aria-pressed": "false", onclick: pick(c) }, text);
  const big = (c, title, text, pic) => el(pic ? "button.choice" : "button.choice.plain", { type: "button", "data-choice": c, "aria-pressed": "false", onclick: pick(c) }, pic && picture(pic, brand), el("span.cap", {}, el("b", {}, title), text && el("span", {}, text)));
  let body;
  if (q.ask === "picture") {
    const sides = flip(q.id) ? ["b", "a"] : ["a", "b"];
    typed.hidden = true;
    body = [el("div.choices.pics", {}, sides.map(s => big(s, card[s].title, card[s].text, `${q.id}-${s}`))),
      el("div.others", {}, el("button.btn", { type: "button", "data-choice": "own", "aria-pressed": "false", onclick: () => { typed.hidden = false; kind = "typed"; choice = ""; mark(); box.focus(); } }, "Neither, let me explain"), q.id !== "size" && other("none", "I don’t need this"), other("undecided", "Not decided yet")),
      typed, el("p.soft.small", { style: "margin-top:1rem" }, "These are examples of how it could work, not the final design.")];
  } else if (q.ask === "writer") body = [el("div.choices", {}, big("client", "I will give it", "You send the text and photos."), big("developer", "Please write it for me", "The developer writes it and you check it.")), el("div.others", {}, other("undecided", "Not decided yet"))];
  else body = [typed, el("div.others", {}, q.ask === "date" && other("nodate", "No fixed date"), other("undecided", "Not decided yet"))];
  const total = data.asked, at = data.answered;
  fill(main, el("div.steps-line", { role: "img", "aria-label": `Question ${at + 1} of ${total}` }, Array.from({ length: total }, (_, n) => el(n < at ? "i.ok" : n === at ? "i.at" : "i"))),
    el("h1", { tabindex: "-1" }, q.question), q.words && el("p.wrote", {}, "You wrote ", el("q", {}, q.words), q.ask === "picture" ? ". Tap the one you had in mind." : "."), body);
  bottom(el("span.soft", {}, `Question ${at + 1} of ${total}`), save);
  scrollTo(0, 0);
  $("h1", main).focus({ preventScroll: true });
}

function bottom(...inside) {
  $(".go")?.remove();
  if (inside.length) main.after(el("div.go", {}, el("div.wrap", {}, inside)));
}

function brief() {
  const { client, freelancer } = data.agreed, open = data.lines.filter(x => x.open).length, both = client && freelancer;
  const agree = el("button.btn.main", { onclick: () => send(() => api("/client/agree", { key, method: "POST", body: { seen: data.seen } }), agree) }, "Agree to this brief");
  fill(main, el("h1", { tabindex: "-1" }, both ? "You both agreed" : client ? "Thank you, you agreed" : data.asked ? "Thank you. Here is your brief" : "Here is your brief"),
    el("p.wrote", {}, both ? `Version ${data.versions[0].number} was saved on ${clock(data.versions[0].agreed_at)}.` : client ? "The freelancer will read it and agree too. You can close this page." : "Please read it once. Every line shows where it came from."),
    paper(data.lines),
    !client && el("div.agreebox", {}, agree, el("span.soft", {}, open ? `${open === 1 ? "One point is" : `${open} points are`} still open. You can agree now and settle ${open === 1 ? "it" : "them"} later.` : "If something is wrong, tell the freelancer before you agree.")),
    both && el("div.agreebox", {}, el("button.btn", { onclick: () => print() }, "Print or save as PDF")),
    el("p.soft.small", { style: "margin-top:1.5rem" }, "This brief is a summary of the work. It is not a legal contract."));
  bottom();
  fill($("#print"), el("h1", {}, data.title), both ? el("p", {}, `Agreed by both on ${clock(data.versions[0].agreed_at)}. This is a summary, not a legal contract.`) : null, paper(data.lines));
  scrollTo(0, 0);
}

function draw() { data.questions.length ? question(data.questions[0]) : brief(); }

function lost(e) {
  bottom();
  fill(main, el("div.read", {}, el("h1", {}, e.status === 404 ? "This link has ended" : "The page did not open"), el("p", {}, e.status === 404 ? "Links work for 14 days. Please ask the person who sent it for a new one." : e.message), e.status !== 404 && el("p", {}, el("button.btn", { onclick: () => location.reload() }, "Try again"))));
}

// Once the questions are done, the page follows changes such as the freelancer's agreement
async function look() {
  if (!document.hidden && !sending && !data.questions.length) {
    try { const fresh = await api(`/client?rev=${data.rev}`, { key }); if (!fresh.same && !sending) { const seal = both(fresh) && !both(data); data = fresh; draw(); if (seal) sealed(data.versions[0].number); } } catch (e) { if (e.status === 404) return lost(e); }
  }
  setTimeout(look, 5000);
}

try {
  if (!key) throw Object.assign(new Error(), { status: 404 });
  const [mine, list] = await Promise.all([api("/client", { key }), api("/cards")]);
  data = mine;
  cards = Object.fromEntries(list.map(c => [c.id, c]));
  draw();
  setTimeout(look, 5000);
} catch (e) { lost(e); }
