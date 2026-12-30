// BriefReady: the question page opened from a link.
// It shows only questions. Nothing is selected in advance, and "Not sure" is always possible.
"use strict";

const $ = (id) => document.getElementById(id);
const url = `/api/client/${location.pathname.split("/").pop()}`;
let questions = [];

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (v !== false && v != null) node.setAttribute(k, v === true ? "" : v);
  }
  node.append(...children.filter((c) => c != null));
  return node;
}

function choice(q, value, text) {
  return el("label", { class: "choice" }, el("input", { type: "radio", name: q.id, value }), el("span", {}, text));
}

function questionBox(q, again) {
  const typed = !q.small || !q.big;
  const box = el("fieldset", { id: `q-${q.id}`, class: "sui-surface" }, el("legend", {}, q.question), q.quote ? el("p", { class: "said" }, `You wrote: \u201c${q.quote}\u201d`) : null);
  if (again) box.append(el("p", { class: "error" }, "That still leaves some doubt. Please be more exact, for example a date like 15 January."));
  if (!typed) box.append(choice(q, "small", q.small), choice(q, "big", q.big), choice(q, "other", "Something else"));
  const text = el("textarea", { rows: 2, maxlength: 600, "aria-label": `Your answer: ${q.question}`, placeholder: "Write it in your own words" });
  text.hidden = !typed;
  box.append(text, choice(q, "unsure", "Not sure, let's talk"), el("p", { class: "error", "aria-live": "polite" }));
  box.addEventListener("change", (e) => {
    if (e.target.type !== "radio") return;
    if (typed) text.value = "";
    else text.hidden = e.target.value !== "other";
    if (!typed && !text.hidden) text.focus();
    clear(box);
  });
  text.addEventListener("input", () => {
    if (typed) box.querySelector("input").checked = false; // typing replaces "Not sure"
    clear(box);
  });
  return box;
}

// How many questions have an answer
function progress() {
  const n = questions.filter((q) => { const b = $(`q-${q.id}`), t = b.querySelector("textarea"), c = b.querySelector("input:checked"); return c && c.value !== "other" ? true : !!t.value.trim(); }).length;
  $("progress").textContent = `${n} of ${questions.length} answered`;
}

function clear(box) {
  progress();
  box.classList.remove("bad");
  box.lastElementChild.textContent = "";
  $("form-error").textContent = "";
}

function draw(data, unclear = [], sent = false) {
  questions = data.questions;
  $("questions").replaceChildren(...questions.map((q) => questionBox(q, unclear.includes(q.id))));
  progress();
  $("form").hidden = !questions.length;
  $("done").hidden = !data.answered.length;
  $("answers").replaceChildren(...data.answered.flatMap((a) => [el("dt", {}, a.question), el("dd", {}, a.answer)]));
  $("intro").hidden = !questions.length || sent;
  $("title").textContent = questions.length ? (sent ? "Thank you" : "A few questions about your project") : "Thank you, that is everything";
  $("message").textContent = sent ? (questions.length ? "Your answers were sent. The questions below are still open. You can answer them now or come back later with the same link." : "Your answers were sent. They are now part of your brief.") : questions.length ? "" : "There are no open questions right now.";
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const answers = [];
  let firstBad = null;
  for (const q of questions) {
    const box = $(`q-${q.id}`);
    const text = box.querySelector("textarea").value.trim();
    const typed = !q.small || !q.big;
    const picked = box.querySelector("input:checked")?.value || (typed && text ? "other" : "");
    const problem = !picked ? (typed ? "Please write an answer, or choose \u201cNot sure\u201d." : "Please choose one. \u201cNot sure\u201d is fine too.") : picked === "other" && !text ? "Please write your answer." : "";
    box.lastElementChild.textContent = problem;
    box.classList.toggle("bad", !!problem);
    if (problem) firstBad ||= box;
    else answers.push({ id: q.id, choice: picked, text: picked === "other" ? text : "" });
  }
  if (firstBad) {
    $("form-error").textContent = "Some questions still need an answer.";
    firstBad.querySelector("input").focus();
    return;
  }
  $("send").disabled = true;
  try {
    const res = await fetch(`${url}/answers`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Your answers could not be sent. Please try again.");
    draw(data, data.still_unclear, true);
    scrollTo(0, 0);
  } catch (err) {
    $("form-error").textContent = err instanceof TypeError ? "No internet connection. Your answers are still here, please try again." : err.message;
  } finally {
    $("send").disabled = false;
  }
});

(async () => {
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail);
    draw(data);
  } catch (err) {
    $("intro").hidden = true;
    $("title").textContent = "This link did not open";
    $("message").textContent = err instanceof TypeError ? "Please check your internet and reload the page." : err.message;
  }
})();
