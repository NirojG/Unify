let payload = { jobs: [], state: {} },
  filter = "match",
  savedOnly = false,
  lastResponse = "",
  loadFailed = false;
let recentOnly = new URLSearchParams(location.search).get("view") === "recent";
let currentPage = 1;
const pageSize = 10;
const hosted = window.UNIFY_CONFIG?.hosted === true;
const bookmarkKey = "unify-jobs-bookmarks-v1";
function bookmarks() {
  try {
    return JSON.parse(localStorage.getItem(bookmarkKey) || "{}");
  } catch (error) {
    return {};
  }
}
function hostedJobs(value) {
  const saved = bookmarks(),
    seen = new Set(value.jobs.map((job) => job.id));
  value.jobs = value.jobs.map((job) => ({
    ...job,
    saved: Boolean(saved[job.id]),
  }));
  for (const job of Object.values(saved))
    if (!seen.has(job.id))
      value.jobs.push({ ...job, saved: true, active: false });
  return value;
}
const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const dateKey = (value) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Helsinki",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
const dateLabel = (value) =>
  value
    ? new Date(value + "T12:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
const heart =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>';
const pin =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>';
function render() {
  const opened = new Set(
    [...document.querySelectorAll("details[data-job][open]")].map(
      (d) => d.dataset.job,
    ),
  );
  const focused = document.activeElement?.matches(
    ".save, details[data-job] summary",
  )
    ? {
        id: document.activeElement.closest("[data-card]").dataset.card,
        save: document.activeElement.matches(".save"),
      }
    : null;
  const jobs = payload.jobs;
  $("matches").textContent = jobs.filter(
    (j) => j.status === "match" && j.active,
  ).length;
  $("reviewCount").textContent = jobs.filter(
    (j) => j.status === "review" && j.active,
  ).length;
  $("new").textContent = jobs.filter(
    (j) =>
      j.status === "match" && dateKey(j.first_seen) === dateKey(Date.now()),
  ).length;
  $("savedCount").textContent = jobs.filter((j) => j.saved).length;
  $("status").textContent = payload.state.message;
  $("refresh").disabled = false;
  $("refresh").textContent = recentOnly ? "Show all jobs →" : "Recent jobs →";
  $("jobs").setAttribute("aria-busy", "false");
  const run = payload.last_run;
  $("last").textContent = run
    ? run.error
      ? "Last collection failed"
      : (run.complete ? "Updated " : "Collection published · ") +
        new Date(run.finished).toLocaleString("en-GB", {
          timeZone: "Europe/Helsinki",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
    : "Awaiting first collection";
  const locations = [
    ...new Set(jobs.map((j) => j.location).filter(Boolean)),
  ].sort();
  const selected = $("location").value;
  if (JSON.stringify(locations) !== $("location").dataset.options) {
    $("location").innerHTML =
      '<option value="">All locations</option>' +
      locations
        .map((l) => `<option value="${esc(l)}">${esc(l)}</option>`)
        .join("");
    $("location").dataset.options = JSON.stringify(locations);
    $("location").value = selected;
  }
  const query = $("search").value.toLowerCase().trim();
  const location = $("location").value;
  const interest = $("workType").value;
  const practical =
    /clean|warehouse|restaurant|kitchen|waiter|waitress|dishwash|housekeep|delivery|courier|driver|cook|chef|retail|cashier|construction|production|factory|packing|picker|gardener|maintenance/i;
  const gig = /gig|temporary|seasonal|part.time|on.call|summer|keikka/i;
  let shown = jobs.filter(
    (j) =>
      (savedOnly
        ? j.saved
        : (filter === "match"
            ? ["match", "review"].includes(j.status)
            : j.status === filter) && j.active) &&
      (!recentOnly || Date.parse(j.first_seen) >= Date.now() - 7 * 86400000) &&
      (!interest ||
        (interest === "practical" ? practical : gig).test(
          j.title + " " + j.description,
        )) &&
      (!location || j.location === location) &&
      [j.title, j.company, j.description]
        .join(" ")
        .toLowerCase()
        .includes(query),
  );
  shown.sort(
    (a, b) =>
      (Date.parse(b.first_seen) || 0) - (Date.parse(a.first_seen) || 0) ||
      a.id.localeCompare(b.id),
  );
  if ($("sort").value === "expiry")
    shown.sort((a, b) =>
      (a.expires || "9999").localeCompare(b.expires || "9999"),
    );
  $("count").textContent =
    `${shown.length} ${recentOnly ? "recent " : ""}${shown.length === 1 ? "opportunity" : "opportunities"}`;
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  currentPage = Math.min(currentPage, pages);
  const start = (currentPage - 1) * pageSize,
    total = shown.length;
  shown = shown.slice(start, start + pageSize);
  $("pageStatus").textContent = total
    ? `Showing ${start + 1}–${start + shown.length} of ${total}`
    : "";
  $("pagination").hidden = pages === 1;
  const pageNumbers = [
    ...new Set([
      1,
      pages,
      ...Array.from({ length: 5 }, (_, i) => currentPage + i - 2).filter(
        (n) => n >= 1 && n <= pages,
      ),
    ]),
  ].sort((a, b) => a - b);
  $("pagination").innerHTML =
    `<button data-page="${currentPage - 1}" ${currentPage === 1 ? "disabled" : ""}>Previous</button>` +
    pageNumbers
      .map(
        (n, i) =>
          `${i && n > pageNumbers[i - 1] + 1 ? '<span aria-hidden="true">…</span>' : ""}<button data-page="${n}" aria-label="Page ${n}" ${n === currentPage ? 'aria-current="page"' : ""}>${n}</button>`,
      )
      .join("") +
    `<button data-page="${currentPage + 1}" ${currentPage === pages ? "disabled" : ""}>Next</button>`;
  document.querySelectorAll(".tab").forEach((b) => {
    b.disabled = savedOnly;
    b.setAttribute(
      "aria-pressed",
      String(!savedOnly && b.dataset.filter === filter),
    );
    b.classList.toggle("active", !savedOnly && b.dataset.filter === filter);
  });
  $("jobs").innerHTML = shown.length
    ? shown
        .map(
          (j) =>
            `<article class="card" data-card="${esc(j.id)}"><div class="card-top"><div class="avatar" aria-hidden="true">${esc(j.company?.slice(0, 1) || "U")}</div><div class="job-heading"><p class="company">${esc(j.company || "Employer not specified")}</p><h2>${esc(j.title)}</h2></div><button class="save ${j.saved ? "selected" : ""}" data-id="${esc(j.id)}" aria-label="${j.saved ? "Unsave" : "Save"} ${esc(j.title)}" aria-pressed="${j.saved}">${heart}</button></div><div class="meta">${pin}<span>${esc(j.location || "Location not specified")}${j.expires ? " · Closes " + esc(dateLabel(j.expires)) : ""}${!j.active ? " · No longer in search results" : ""}</span></div><span class="badge ${esc(j.status)}">${j.status === "match" ? "English listed" : j.status === "excluded" ? "Other language required" : "English + other languages · Check requirements"}</span><details data-job="${esc(j.id)}" ${opened.has(j.id) ? "open" : ""}><summary>Job details</summary><p class="description">${esc(j.description)}</p><small>Last checked ${esc(new Date(j.checked).toLocaleString("en-GB", { timeZone: "Europe/Helsinki" }))} · Helsinki time</small></details><div class="job-footer"><span class="source">Source: Työmarkkinatori</span><a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer" aria-label="View original advert for ${esc(j.title)}">View original advert ↗</a></div></article>`,
        )
        .join("")
    : `<div class="empty"><span class="empty-mark" aria-hidden="true">${savedOnly ? "♡" : "⌕"}</span><h2>${query || location ? "No jobs match these filters" : savedOnly ? "Keep your possibilities close" : payload.state.running ? "Finding your next opportunity…" : "Your next opportunity is on its way"}</h2><p>${query || location ? "Try a different keyword or location, or clear your filters." : savedOnly ? "Tap the heart on a job to save it here for later." : payload.state.running ? "We’re reading public job pages. Results appear as they arrive." : hosted ? "No jobs in this view yet. Try all jobs or another filter; check back after the next collection." : "Refresh jobs to collect listings. Uncertain language requirements appear under Needs review."}</p></div>`;
  if (focused) {
    const card = [...document.querySelectorAll("[data-card]")].find(
      (c) => c.dataset.card === focused.id,
    );
    card
      ?.querySelector(focused.save ? ".save" : "summary")
      ?.focus({ preventScroll: true });
  }
}
async function load() {
  try {
    const response = await fetch(
      hosted ? "/auth/index.php?action=jobs" : "/api/jobs",
    );
    if (!response.ok) throw Error("Server unavailable");
    const text = await response.text();
    if (text !== lastResponse || loadFailed) {
      payload = JSON.parse(text);
      if (hosted) payload = hostedJobs(payload);
      render();
      lastResponse = text;
    }
    loadFailed = false;
  } catch (error) {
    loadFailed = true;
    $("count").textContent = "Listings unavailable";
    $("status").textContent = hosted
      ? "Jobs are temporarily unavailable. Please try again shortly."
      : "Cannot connect to the local app. Start the server with start.ps1.";
    $("jobs").setAttribute("aria-busy", "false");
    if (!lastResponse)
      $("jobs").innerHTML = hosted
        ? '<div class="empty"><h2>We’ll be back shortly.</h2><p>Job listings are temporarily unavailable. Please try again.</p></div>'
        : '<div class="empty"><span class="empty-mark">U</span><h2>Let’s get connected.</h2><p>Start the local Python app to see your collected jobs. We’ll reconnect automatically.</p></div>';
  }
}
$("jobs").addEventListener("click", async (event) => {
  const button = event.target.closest(".save");
  if (!button) return;
  button.disabled = true;
  try {
    if (hosted) {
      const saved = bookmarks(),
        job = payload.jobs.find((j) => j.id === button.dataset.id);
      if (saved[job.id]) delete saved[job.id];
      else saved[job.id] = job;
      localStorage.setItem(bookmarkKey, JSON.stringify(saved));
      lastResponse = "";
    } else {
      const response = await fetch(
        "/api/save/" + encodeURIComponent(button.dataset.id),
        { method: "POST" },
      );
      if (!response.ok) throw Error("Save failed");
    }
    await load();
  } catch (error) {
    $("status").textContent =
      "Could not update your saved job. Please try again.";
  } finally {
    button.disabled = false;
  }
});
$("refresh").onclick = () => {
  recentOnly = !recentOnly;
  savedOnly = false;
  currentPage = 1;
  const url = new URL(location.href);
  if (recentOnly) url.searchParams.set("view", "recent");
  else url.searchParams.delete("view");
  history.pushState({}, "", url);
  $("all").classList.add("active");
  $("saved").classList.remove("active");
  $("all").setAttribute("aria-pressed", "true");
  $("saved").setAttribute("aria-pressed", "false");
  render();
  document.querySelector(".list-head").scrollIntoView({ block: "start" });
};
window.addEventListener("popstate", () => {
  recentOnly = new URLSearchParams(location.search).get("view") === "recent";
  currentPage = 1;
  render();
});
["search", "location", "sort", "workType"].forEach((id) =>
  $(id).addEventListener(id === "search" ? "input" : "change", () => {
    currentPage = 1;
    render();
  }),
);
$("clear").onclick = () => {
  currentPage = 1;
  $("workType").value = "";
  $("search").value = "";
  $("location").value = "";
  $("sort").value = "new";
  render();
  $("search").focus();
};
document.querySelectorAll(".tab").forEach(
  (button) =>
    (button.onclick = () => {
      filter = button.dataset.filter;
      currentPage = 1;
      render();
    }),
);
for (const [id, value] of [
  ["all", false],
  ["saved", true],
])
  $(id).onclick = () => {
    savedOnly = value;
    currentPage = 1;
    for (const [name, active] of [
      ["all", !value],
      ["saved", value],
    ]) {
      $(name).classList.toggle("active", active);
      $(name).setAttribute("aria-pressed", String(active));
    }
    render();
  };
document.addEventListener("click", (event) => {
  if (!event.target.closest(".explore"))
    document.querySelector(".explore").open = false;
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    const menu = document.querySelector(".explore");
    if (menu.open) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  }
});
$("pagination").onclick = (event) => {
  const button = event.target.closest("button[data-page]");
  if (!button || button.disabled) return;
  currentPage = Number(button.dataset.page);
  render();
  document.querySelector(".list-head").scrollIntoView({ block: "start" });
  $("pagination")
    .querySelector("[aria-current]")
    ?.focus({ preventScroll: true });
};
if (hosted)
  document.querySelector(".collection>small").textContent =
    "Showing the latest published collection. Always check the original advert. Saved jobs stay in this browser.";
load();
setInterval(load, hosted ? 60000 : 5000);

let assistantReturnFocus = null;
function setAssistant(open) {
  if (open) {
    assistantReturnFocus = document.activeElement;
    if (!$("assistant-frame").getAttribute("src"))
      $("assistant-frame").src =
        window.UNIFY_LINKS?.ai || "https://unify.ghanti.org/";
  }
  $("assistant-panel").hidden = !open;
  $("assistant-launcher").setAttribute("aria-expanded", String(open));
  document
    .querySelectorAll(".assistant-trigger")
    .forEach((b) => b.setAttribute("aria-expanded", String(open)));
  if (open) {
    $("assistant-close").focus();
    const frame = $("assistant-frame");
    if (frame.src)
      frame.contentWindow?.postMessage(
        { type: "unify:opened" },
        new URL(frame.src).origin,
      );
  } else assistantReturnFocus?.focus({ preventScroll: true });
}
$("assistant-launcher").onclick = () =>
  setAssistant($("assistant-panel").hidden);
$("assistant-close").onclick = () => setAssistant(false);
document.querySelectorAll(".assistant-trigger").forEach((button) => {
  button.setAttribute("aria-controls", "assistant-panel");
  button.setAttribute("aria-expanded", "false");
  button.onclick = () => setAssistant(true);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !$("assistant-panel").hidden)
    setAssistant(false);
});
