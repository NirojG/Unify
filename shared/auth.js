"use strict";
// account.js is loaded first by the build; the API keeps credentials in HttpOnly cookies.
const $ = (id) => document.getElementById(id);
let mode = "login",
  busy = false,
  ready = false,
  linkToken = "";
const descriptions = {
  login: [
    "Sign in to Unify.",
    "Access your account and community activity.",
    "Sign in",
  ],
  register: [
    "Create your account.",
    "Use your email to create a Unify account.",
    "Create account",
  ],
  forgot: [
    "Reset your password.",
    "We’ll email you a link to reset your password.",
    "Send reset link",
  ],
  resend: [
    "Check your inbox.",
    "Request a fresh email verification link.",
    "Send verification link",
  ],
  verify: [
    "Verify your email.",
    "Confirm your email to activate your account.",
    "Verify email",
  ],
  reset: [
    "Reset your password.",
    "Choose a new, unique password for your account.",
    "Update password",
  ],
};
function notice(text, type = "") {
  const node = $("authStatus");
  node.textContent = text;
  node.className = "auth-status " + type;
}
function render(next) {
  mode = next;
  const [title, subtitle, label] = descriptions[mode];
  $("authTitle").textContent = title;
  $("authSubtitle").textContent = subtitle;
  $("submitAuth").textContent = label;
  $("nameField").hidden = mode !== "register";
  $("name").required = mode === "register";
  $("emailField").hidden = ["verify", "reset"].includes(mode);
  $("email").required = !["verify", "reset"].includes(mode);
  $("passwordField").hidden = !["login", "register", "reset"].includes(mode);
  $("password").required = ["login", "register", "reset"].includes(mode);
  $("password").minLength = mode === "login" ? 1 : 12;
  $("password").autocomplete =
    mode === "login" ? "current-password" : "new-password";
  $("passwordHelp").hidden = !["register", "reset"].includes(mode);
  $("googleArea").hidden = !["login", "register"].includes(mode);
  document.querySelector(".auth-tabs").hidden = ["verify", "reset"].includes(
    mode,
  );
  document.querySelector(".form-extra").hidden = mode !== "login";
  document
    .querySelectorAll("[data-mode]")
    .forEach((button) =>
      button.setAttribute("aria-pressed", String(button.dataset.mode === mode)),
    );
  $("password").value = "";
}
function lock(value) {
  busy = value;
  $("submitAuth").disabled = value || !ready;
  $("google").disabled = value || !ready || !UnifyAccount.googleEnabled;
  document
    .querySelectorAll("[data-mode],#forgot,#resend")
    .forEach((button) => (button.disabled = value));
}
document.querySelectorAll("[data-mode]").forEach(
  (button) =>
    (button.onclick = () => {
      notice("");
      render(button.dataset.mode);
    }),
);
$("forgot").onclick = () => {
  notice("");
  render("forgot");
};
$("resend").onclick = () => {
  notice("");
  render("resend");
};
$("showPassword").onclick = () => {
  const show = $("password").type === "password";
  $("password").type = show ? "text" : "password";
  $("showPassword").textContent = show ? "Hide" : "Show";
  $("showPassword").setAttribute(
    "aria-label",
    show ? "Hide password" : "Show password",
  );
  $("showPassword").setAttribute("aria-pressed", String(show));
};
$("authForm").onsubmit = async (event) => {
  event.preventDefault();
  if (busy || !ready) return;
  lock(true);
  notice("Working on it…");
  try {
    const data = await UnifyAccount.request(mode, {
      name: $("name").value,
      email: $("email").value,
      password: $("password").value,
      token: linkToken,
    });
    $("password").value = "";
    if (mode === "login") {
      location.assign("/dashboard.html");
      return;
    }
    if (mode === "verify" || mode === "reset") {
      linkToken = "";
      render("login");
    }
    notice(data.message || "Done.", "success");
    $("authStatus").focus();
  } catch (error) {
    notice(error.message, "error");
    $("authStatus").focus();
  } finally {
    lock(false);
  }
};
$("google").onclick = async () => {
  if (busy) return;
  lock(true);
  try {
    const data = await UnifyAccount.request("google-start");
    const url = new URL(data.url);
    if (url.origin !== "https://accounts.google.com")
      throw Error("Could not start Google sign-in.");
    location.assign(url.href);
  } catch (error) {
    notice(error.message, "error");
    lock(false);
  }
};
(async () => {
  const url = new URL(location.href);
  const flow = url.searchParams.get("flow");
  linkToken = new URLSearchParams(url.hash.slice(1)).get("token") || "";
  if (url.hash) {
    url.hash = "";
    history.replaceState(null, "", url);
  }
  if (["verify", "reset"].includes(flow) && linkToken) render(flow);
  else render("login");
  try {
    const data = await UnifyAccount.session();
    ready = true;
    lock(false);
    notice(
      url.searchParams.get("error") === "google"
        ? "Google sign-in did not finish. Try again, or use your existing email sign-in."
        : "",
      url.searchParams.get("error") ? "error" : "",
    );
    $("googleNote").textContent = data.google_enabled
      ? ""
      : "Google sign-in will be available once this server is configured.";
    if (data.user && !linkToken) location.replace("/dashboard.html");
  } catch {
    notice(
      "Accounts are not connected in this preview. You can still explore Unify as a guest.",
      "error",
    );
  }
})();
