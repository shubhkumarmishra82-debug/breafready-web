// Sign in and sign up
"use strict";

const form = $("account-form"), signup = form.dataset.kind === "signup";

document.querySelectorAll("[data-show]").forEach((b) => b.addEventListener("click", () => {
  const input = $(b.dataset.show), show = input.type === "password";
  input.type = show ? "text" : "password";
  b.textContent = show ? "Hide" : "Show";
  b.setAttribute("aria-pressed", show);
}));

if (signup) {
  const check = () => {
    const p = $("password").value, c = $("confirm").value;
    $("rule-long").classList.toggle("good", p.length >= 8);
    $("rule-long").textContent = p.length >= 8 ? "8 characters or more: done" : "8 characters or more";
    $("rule-same").classList.toggle("good", !!c && c === p);
    $("rule-same").textContent = !c ? "" : c === p ? "Both passwords match" : "The passwords do not match yet";
  };
  $("password").addEventListener("input", check);
  $("confirm").addEventListener("input", check);
}

// Only go to a page of this website after signing in
const next = new URLSearchParams(location.search).get("next") || "";
const target = /^\/(app|admin)(\/[\w-]+)?$/.test(next) ? next : "";

form.addEventListener("input", () => { $("account-error").textContent = ""; });
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const get = (id) => $(id)?.value ?? "";
  const name = get("username").trim().toLowerCase();
  const problem = !/^[a-z0-9][a-z0-9_]{2,29}$/.test(name) && signup ? ["username", "Username must be 3 to 30 characters: letters, numbers and _ only."]
    : !name ? ["username", "Type your username."]
    : signup && get("password").length < 8 ? ["password", "Password must be at least 8 characters."]
    : !get("password") ? ["password", "Type your password."]
    : signup && get("password") !== get("confirm") ? ["confirm", "The two passwords are not the same."] : null;
  $("account-error").textContent = problem?.[1] || "";
  if (problem) return $(problem[0]).focus();
  try {
    const user = await busy($("account-button"), signup ? "Creating..." : "Signing in...", () => api("POST", signup ? "/api/signup" : "/api/login", { username: name, password: get("password"), ...(signup ? { confirm: get("confirm") } : {}) }));
    location.href = target || (user.is_admin ? "/admin" : "/app");
  } catch (err) { $("account-error").textContent = err.message; }
});
