"use strict";
// One lazy-loaded chat across services. Closing it keeps the page and chat intact.
(() => {
  document.getElementById("assistant-panel")?.remove();
  document.getElementById("assistant-launcher")?.remove();
  const panel = document.createElement("dialog");
  panel.id = "unify-assistant";
  panel.className = "unify-assistant";
  panel.setAttribute("aria-labelledby", "unify-assistant-title");
  panel.innerHTML = `<header class="unify-assistant-heading"><div><strong id="unify-assistant-title">UnifyAI</strong><small>Ask without leaving your page</small></div><a class="unify-assistant-full" target="_blank" rel="noopener" aria-label="Open full UnifyAI">Open full chat</a><button type="button" class="unify-assistant-close" aria-label="Close UnifyAI">\u00d7</button></header><p class="unify-assistant-context" role="status">Your page stays right here.</p><iframe title="UnifyAI compact chat" referrerpolicy="same-origin"></iframe>`;
  const launcher = document.createElement("button");
  launcher.type = "button";
  launcher.className = "unify-assistant-launcher";
  launcher.textContent = "\u2726 Ask UnifyAI";
  launcher.setAttribute("aria-controls", panel.id);
  launcher.setAttribute("aria-expanded", "false");
  document.body.append(panel, launcher);
  const frame = panel.querySelector("iframe");
  const context = panel.querySelector(".unify-assistant-context");
  const full = panel.querySelector("a");
  let returnFocus, ready = false, pending = null;
  const ai = new URL(window.UNIFY_LINKS?.ai || "/ai/", location.href);
  full.href = ai.href;
  function deliverContext() {
    if (!ready || !pending) return;
    frame.contentWindow.postMessage({ type: "unify:context", ...pending }, ai.origin);
    pending = null;
  }
  function open(selection) {
    // Older deployments on separate hosts keep their existing full-chat link.
    if (ai.origin !== location.origin) { window.open(ai.href, "_blank", "noopener"); return; }
    returnFocus = document.activeElement;
    if (selection) {
      const characters = [...selection.prompt];
      while (new TextEncoder().encode(characters.join("")).length > 3800) characters.pop();
      pending = { title: selection.title, prompt: characters.join("") };
      context.textContent = "Question ready to review: " + selection.title;
    }
    if (!frame.getAttribute("src")) {
      const url = new URL(ai); url.searchParams.set("embed", "service"); frame.src = url.href;
    }
    if (!panel.open) panel.showModal();
    launcher.setAttribute("aria-expanded", "true");
    panel.querySelector("button").focus();
    deliverContext();
  }
  function close() { panel.close(); }
  panel.querySelector("button").onclick = close;
  launcher.onclick = () => open();
  panel.addEventListener("close", () => {
    launcher.setAttribute("aria-expanded", "false");
    returnFocus?.focus({ preventScroll: true });
  });
  panel.addEventListener("click", (event) => {
    if (event.target !== panel) return;
    const box = panel.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
  });
  window.addEventListener("message", (event) => {
    if (event.source !== frame.contentWindow || event.origin !== ai.origin) return;
    if (event.data?.type === "unify:ready") { ready = true; deliverContext(); }
    if (event.data?.type === "unify:close") close();
    if (event.data?.type === "unify:context-busy") context.textContent = "Finish the current reply, then choose the listing again.";
    if (event.data?.type === "unify:thread") {
      const url = new URL(ai);
      if (/^[a-f0-9]{32}$/.test(event.data.id || "")) url.searchParams.set("chat", event.data.id);
      full.href = url.href;
    }
  });
  document.querySelectorAll(".assistant-trigger").forEach(button => {
    button.setAttribute("aria-haspopup", "dialog"); button.onclick = () => open();
  });
  window.UnifyAssistant = { open };
})();
