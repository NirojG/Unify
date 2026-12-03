"use strict";
window.UnifyAccount = {
  csrf: "",
  user: null,
  googleEnabled: false,
  async session(signal) {
    const response = await fetch("/auth/index.php?action=session", {
      credentials: "same-origin",
      cache: "no-store",
      signal: signal || AbortSignal.timeout(10000),
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || "Accounts are unavailable.");
    this.csrf = data.csrf;
    this.user = data.user;
    this.googleEnabled = data.google_enabled;
    return data;
  },
  async request(action, body = {}, signal) {
    signal = signal || AbortSignal.timeout(15000);
    if (!this.csrf) await this.session(signal);
    const response = await fetch(
      "/auth/index.php?action=" + encodeURIComponent(action),
      {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": this.csrf,
        },
        body: JSON.stringify(body),
        signal,
      },
    );
    let data;
    try {
      data = await response.json();
    } catch {
      throw Error("The service is temporarily unavailable. Please try again.");
    }
    if (!response.ok) {
      const error = Error(data.error || "Could not complete the request.");
      error.status = response.status;
      throw error;
    }
    if (data.csrf) this.csrf = data.csrf;
    if (data.user) this.user = data.user;
    return data;
  },
};
document.querySelectorAll("[data-account-link]").forEach(async (link) => {
  try {
    const data = await UnifyAccount.session();
    if (data.user) {
      link.textContent = "My dashboard";
      link.href = "/dashboard.html";
    }
  } catch {
    /* Guest navigation remains usable when accounts are offline. */
  }
});
document.querySelectorAll("[data-signout]").forEach(async (button) => {
  try { const data = await UnifyAccount.session(); button.hidden = !data.user; } catch { button.hidden = true; }
  button.addEventListener("click", async () => {
    button.disabled = true;
    try { await UnifyAccount.request("logout"); location.assign("/auth.html"); }
    catch { button.disabled = false; button.textContent = "Try sign out again"; }
  });
});
