"use strict";
// Suggestions enhance ordinary text fields; existing/custom values stay valid.
(() => {
  const data = window.UnifyProfileOptions;
  if (!data) return;
  const normalize = (value) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fi").replace(/[-–]/g, " ").trim();
  for (const [id, entries, title] of [
    ["profileUniversity", data.universities, "Universities"],
    ["profileCity", data.cities, "Cities and municipalities"],
  ]) {
    const input = document.getElementById(id);
    if (!input) continue;
    const wrapper = document.createElement("div");
    wrapper.className = "profile-picker";
    input.before(wrapper);
    wrapper.append(input);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "picker-toggle";
    toggle.setAttribute("aria-label", `Browse ${title.toLowerCase()}`);
    toggle.textContent = "⌄";
    const popup = document.createElement("div");
    popup.className = "picker-popup";
    popup.hidden = true;
    const summary = document.createElement("div");
    summary.className = "picker-summary";
    summary.setAttribute("role", "status");
    summary.setAttribute("aria-live", "polite");
    const list = document.createElement("div");
    list.id = `${id}Choices`;
    list.className = "picker-list";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", title);
    popup.append(summary, list);
    wrapper.append(toggle, popup);
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("spellcheck", "false");
    toggle.setAttribute("aria-controls", list.id);
    toggle.setAttribute("aria-expanded", "false");
    let active = -1;
    let matches = [];
    const indexed = entries.map((entry) => ({...entry, search: normalize([entry.label, ...(entry.aliases || [])].join(" "))}));
    function close() {
      popup.hidden = true;
      input.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      active = -1;
    }
    function highlight(index) {
      active = index;
      Array.from(list.children).forEach((option, i) => option.setAttribute("aria-selected", String(i === active)));
      if (active >= 0) {
        const option = list.children[active];
        input.setAttribute("aria-activedescendant", option.id);
        option.scrollIntoView({block: "nearest"});
      } else input.removeAttribute("aria-activedescendant");
    }
    function choose(index) {
      input.value = matches[index].label;
      close();
      input.focus({preventScroll: true});
      input.dispatchEvent(new Event("input", {bubbles: true}));
      // The input listener opens suggestions; selection must leave them closed.
      close();
      input.dispatchEvent(new Event("change", {bubbles: true}));
    }
    function open(all = false) {
      const query = all ? "" : normalize(input.value);
      const words = query.split(/\s+/).filter(Boolean);
      matches = indexed.filter((entry) => words.every((word) => entry.search.includes(word)));
      list.replaceChildren();
      active = -1;
      input.removeAttribute("aria-activedescendant");
      summary.textContent = matches.length ? `${matches.length} ${matches.length === 1 ? "option" : "options"} · type to narrow the list` : "No match. You can keep what you typed.";
      matches.forEach((entry, index) => {
        const option = document.createElement("div");
        option.id = `${id}Choice${index}`;
        option.className = "picker-option";
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");
        const name = document.createElement("span");
        name.textContent = entry.label;
        option.append(name);
        const detail = entry.detail || entry.aliases?.join(" · ");
        if (detail) {
          const small = document.createElement("small");
          small.textContent = detail;
          option.append(small);
        }
        option.addEventListener("pointerdown", (event) => { if (event.pointerType === "mouse") event.preventDefault(); });
        option.addEventListener("click", () => choose(index));
        list.append(option);
      });
      popup.hidden = false;
      input.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-expanded", "true");
    }
    input.addEventListener("focus", () => open());
    input.addEventListener("input", () => open());
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { if (!popup.hidden) { event.preventDefault(); event.stopPropagation(); close(); } }
      else if (["ArrowDown", "ArrowUp"].includes(event.key)) {
        event.preventDefault();
        if (popup.hidden) open();
        if (matches.length) highlight(active < 0 ? (event.key === "ArrowDown" ? 0 : matches.length - 1) : (active + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
      } else if (event.key === "Enter" && !popup.hidden) {
        event.preventDefault();
        if (active >= 0) choose(active);
        else close();
      } else if (event.key === "Tab") close();
    });
    toggle.addEventListener("click", () => {
      const wasOpen = !popup.hidden;
      input.focus({preventScroll: true});
      if (wasOpen) close(); else open(true);
    });
    document.addEventListener("pointerdown", (event) => { if (!wrapper.contains(event.target)) close(); });
    wrapper.addEventListener("focusout", (event) => { if (event.relatedTarget && !wrapper.contains(event.relatedTarget)) close(); });
    window.addEventListener("hashchange", close);
    input.form?.addEventListener("submit", close);
  }
})();
