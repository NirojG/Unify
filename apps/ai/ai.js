"use strict";
const embedded = window.parent !== window && new URLSearchParams(location.search).get("embed") === "service";
if (embedded) document.body.classList.add("ai-embedded");
// Keep app navigation out of the floating chat, including links added later
// to replies or the signed-out history drawer. In-page chat anchors stay local.
if (embedded) {
  const outsideChat = (event) => {
    const link = event.target.closest?.("a[href]");
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (url.origin === location.origin && url.pathname === location.pathname && url.search === location.search && url.hash) return;
    if (!["http:", "https:"].includes(url.protocol)) { event.preventDefault(); return; }
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  };
  document.addEventListener("click", outsideChat, true);
  document.addEventListener("auxclick", outsideChat, true);
}
const notifyParent = (data) => { if (embedded) parent.postMessage(data, location.origin); };
// A brief first-visit welcome; returning visits keep the chat immediately usable.
(() => {
  if (embedded) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let firstVisit = true;
  try {
    firstVisit = sessionStorage.getItem("unify-ai-welcomed") !== "yes";
    sessionStorage.setItem("unify-ai-welcomed", "yes");
  } catch {
    // Storage restrictions should never stop the chat from opening.
  }
  if (!firstVisit) {
    document.body.classList.add("ai-returning");
    return;
  }
  const intro = document.createElement("div");
  intro.className = "ai-arrival";
  intro.setAttribute("aria-hidden", "true");
  const logo = document.createElement("img");
  logo.src = "/assets/unify-logo.jpeg";
  logo.alt = "";
  logo.width = 164;
  const name = document.createElement("strong");
  name.textContent = "UnifyAI";
  const message = document.createElement("p");
  message.textContent = "Built by students, for students.";
  intro.append(logo, name, message);
  document.body.append(intro);
  const dismiss = () => {
    intro.remove();
    document.removeEventListener("pointerdown", dismiss);
    document.removeEventListener("keydown", dismiss);
  };
  intro.addEventListener("animationend", (event) => {
    if (event.target === intro) dismiss();
  });
  document.addEventListener("pointerdown", dismiss, { once: true });
  document.addEventListener("keydown", dismiss, { once: true });
  setTimeout(dismiss, 1600);
})();
const el = (id) => document.getElementById(id);
const input = el("message"),
  messages = el("messages"),
  status = el("chatStatus");
let history = [],
  moduleName = "general",
  busy = false,
  controller = null,
  voiceInteraction = false;
let threadId = "", historyOwner = "", savedThreads = [], moreThreads = false;
let activeThreadTitle = "New conversation", historyQuery = "", historyListVersion = 0;
let loadingChat = false, restoringChat = false, loadingThreadId = "", chatLoadVersion = 0, historyLoadController = null;
const threadViews = new Map();
const wideHistory = window.matchMedia("(min-width: 1000px)");
let desktopHistoryOpen = true;
const historySidebar = el("historySidebar");
function isDesktopHistory() { return wideHistory.matches && !embedded; }
function syncHistoryLayout() {
  const desktop = isDesktopHistory();
  if (desktop) {
    if (el("historyDialog").open) el("historyDialog").close();
    el("historyDock").append(historySidebar);
    el("historyDock").hidden = !desktopHistoryOpen;
  } else {
    el("historyDock").hidden = true;
    el("historyDialog").append(historySidebar);
  }
  el("openHistory").setAttribute("aria-expanded", String(desktop ? desktopHistoryOpen : el("historyDialog").open));
  if (desktop) el("openHistory").removeAttribute("aria-haspopup");
  else el("openHistory").setAttribute("aria-haspopup", "dialog");
}
function closeHistory(focus = false) {
  if (isDesktopHistory()) desktopHistoryOpen = false;
  else if (el("historyDialog").open) el("historyDialog").close();
  syncHistoryLayout();
  if (focus) el("openHistory").focus();
}
function closeHistoryDrawer() {
  if (!isDesktopHistory()) closeHistory();
}
wideHistory.addEventListener("change", syncHistoryLayout);
el("historyDialog").addEventListener("close", () => el("openHistory").setAttribute("aria-expanded", String(isDesktopHistory() && desktopHistoryOpen)));
el("historyDialog").addEventListener("click", event => {
  if (event.target !== el("historyDialog")) return;
  const box = event.target.getBoundingClientRect();
  if (event.clientX > box.right || event.clientX < box.left || event.clientY < box.top || event.clientY > box.bottom) closeHistory(true);
});
syncHistoryLayout();
function setThreadUrl(id, push = false) {
  const url = new URL(location.href);
  if (id) url.searchParams.set("chat", id); else url.searchParams.delete("chat");
  if (url.href !== location.href) window.history[push && !embedded ? "pushState" : "replaceState"](null, "", url);
  notifyParent({ type: "unify:thread", id });
}
function saveThreadView() {
  threadViews.set(threadId || "new", {draft: input.value, scroll: el("conversation").scrollTop});
}
function historyGroup(timestamp) {
  const date = new Date(Number(timestamp) * 1000), today = new Date();
  const key = value => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  const week = new Date(today); week.setDate(today.getDate() - 7);
  return key(date) === key(today) ? "Today" : key(date) === key(yesterday) ? "Yesterday" : key(date) >= key(week) ? "Previous 7 days" : "Earlier";
}
function renderHistory() {
  const list = el("historyList"), focusedId = document.activeElement?.dataset?.threadId;
  list.replaceChildren();let group = "";
  for (const thread of savedThreads) {
    const nextGroup = historyGroup(thread.updated_at);
    if (nextGroup !== group) { const heading = document.createElement("h3"); heading.className = "history-date"; heading.textContent = nextGroup; list.append(heading); group = nextGroup; }
    const button = document.createElement("button");
    button.type = "button"; button.className = "history-item"; button.dataset.threadId = thread.id;
    if (thread.id === threadId) button.setAttribute("aria-current", "page");
    if (thread.id === loadingThreadId) button.classList.add("history-opening");
    button.disabled = busy && !loadingChat; button.title = thread.title;
    const title = document.createElement("span"); title.textContent = thread.title;
    const date = document.createElement("small"); date.textContent = new Date(Number(thread.updated_at) * 1000).toLocaleDateString(undefined, {month: "short", day: "numeric"});
    button.append(title, date); button.onclick = () => openSavedChat(thread.id); list.append(button);
    if (focusedId === thread.id) button.focus({preventScroll:true});
  }
  el("moreHistory").hidden = !moreThreads;
  el("historyHint").textContent = !historyOwner ? "Sign in to save and revisit your chats." : savedThreads.length ? "" : historyQuery ? "No conversations match that title." : "Your conversations will appear here.";
  el("historySignIn").hidden = !!historyOwner;
  el("historySearch").disabled = !historyOwner;
  el("activeChatTitle").textContent = activeThreadTitle;
  el("chatMemory").textContent = historyOwner ? "Saved to your account · reopen anytime in History." : "Sign in to save your chats across visits.";
}
async function refreshHistory(append = false) {
  const ticket = ++historyListVersion, owner = historyOwner, query = historyQuery;
  if (!owner) { renderHistory(); return; }
  el("historyList").setAttribute("aria-busy", "true");
  try {
    const data = await UnifyAccount.request("chat-list", {offset: append ? savedThreads.length : 0, search: query});
    if (ticket !== historyListVersion || owner !== historyOwner || query !== historyQuery) return;
    savedThreads = append ? [...savedThreads, ...data.threads.filter(t => !savedThreads.some(old => old.id === t.id))] : data.threads;
    moreThreads = data.has_more;
    const active = savedThreads.find(thread => thread.id === threadId); if (active) activeThreadTitle = active.title;
    renderHistory();
  } finally { if (ticket === historyListVersion) el("historyList").setAttribute("aria-busy", "false"); }
}
async function openSavedChat(id, {navigate = true} = {}) {
  if (busy && !loadingChat) return;
  if (id === threadId && !loadingChat) { closeHistoryDrawer(); (isDesktopHistory() ? input : el("activeChatTitle")).focus({preventScroll:true}); return; }
  if (!loadingChat) saveThreadView();
  const ticket = ++chatLoadVersion;
  historyLoadController?.abort(); historyLoadController = new AbortController();
  loadingChat = true; loadingThreadId = id; setBusy(true); renderHistory(); status.textContent = "Opening conversation…";
  try {
    const data = await UnifyAccount.request("chat-load", {thread_id: id}, historyLoadController.signal);
    if (ticket !== chatLoadVersion) return;
    threadId = id; activeThreadTitle = data.thread.title; history = []; messages.replaceChildren(); el("welcome").hidden = true;
    restoringChat = true;
    for (const item of data.messages) {
      if (item.sender === "assistant") renderAssistant({...item, reply: item.text}); else addMessage("user", item.text);
      history.push({sender: item.sender, text: item.text});
    }
    restoringChat = false;
    history = history.slice(-6); moduleName = data.messages.at(-1)?.category || "general";
    const view = threadViews.get(id);
    input.value = view?.draft || ""; input.style.height = "auto"; input.dispatchEvent(new Event("input"));
    setThreadUrl(id, navigate); renderHistory(); closeHistoryDrawer();
    el("conversation").scrollTop = view?.scroll ?? el("conversation").scrollHeight;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      messages.animate([{opacity:.55,transform:"translateY(3px)"},{opacity:1,transform:"none"}],{duration:160,easing:"ease-out"});
    status.textContent = "Conversation restored.";
    if (!isDesktopHistory()) el("activeChatTitle").focus({preventScroll:true});
  } catch (error) {
    if (ticket !== chatLoadVersion || error.name === "AbortError") return;
    status.textContent = error.status === 404 ? "This conversation is not available for your account." : "Could not open this conversation. Your current chat is still here.";
  } finally {
    if (ticket === chatLoadVersion) { restoringChat = false; loadingChat = false; loadingThreadId = ""; setBusy(false); renderHistory(); }
  }
}
const recognitionClass =
  window.SpeechRecognition || window.webkitSpeechRecognition;
const recognition = recognitionClass ? new recognitionClass() : null;
const welcomeMessages = [
  [
    "Questions about life in Finland?",
    "Ask about work, housing, transport, or community services.",
  ],
  [
    "What are you looking for today?",
    "Search for opportunities, find a service, or ask a practical question.",
  ],
  [
    "Need help finding work?",
    "Ask about job searches, application requirements, or community gigs.",
  ],
  [
    "Looking for a place to live?",
    "Start with housing questions, rental basics, or public community posts.",
  ],
  [
    "Explore your community.",
    "Ask about activities, student discussions, or ways to get involved.",
  ],
  [
    "Have a practical question?",
    "Get a starting point for transport, tax cards, or healthcare navigation.",
  ],
  [
    "Find something useful.",
    "Ask about second-hand items, free listings, or equipment rentals.",
  ],
  [
    "Plan your next step.",
    "Describe what you need and I’ll help you find a starting point.",
  ],
  [
    "What would you like to understand?",
    "Ask about a service or find relevant public Unify posts.",
  ],
  [
    "Start with your question.",
    "I can help with work, community services, and everyday tasks in Finland.",
  ],
];
const starterPrompts = [
  [
    "studies",
    "My next class",
    "Example schedules and classrooms",
    "What is my next class?",
  ],
  ["studies", "Course results", "Academic preview", "Show my grades"],
  [
    "jobs",
    "Find work",
    "English-friendly opportunities",
    "How can I find English-friendly student jobs in Finland?",
  ],
  [
    "housing",
    "Explore housing",
    "Rooms, rentals, and settling in",
    "What should I check before renting student housing in Finland?",
  ],
  [
    "forum",
    "Ask the community",
    "Questions and discussions",
    "Are there study groups or community discussions in Helsinki?",
  ],
  [
    "activities",
    "Find an activity",
    "Sports, hobbies, and meetups",
    "How can I find activities and meet other students in Finland?",
  ],
  [
    "market",
    "Browse second-hand",
    "Books, furniture, and essentials",
    "What should I check when buying second-hand furniture?",
  ],
  [
    "freecycle",
    "Find free items",
    "Give away or reuse something",
    "Are there free items shared by the Unify community?",
  ],
  [
    "rentals",
    "Borrow equipment",
    "Rentals for the days you need",
    "How do I request equipment through Unify Rentals?",
  ],
  [
    "health",
    "Find a service",
    "Healthcare and practical resources",
    "Where can I find official student healthcare information?",
  ],
];
const topicPrompts = [
  ["Travel", "How do student transport discounts work in Finland?"],
  ["Healthcare", "Where should I start with student healthcare in Finland?"],
  ["Tax cards", "What should I know about Finnish tax cards?"],
  ["Buy & sell", "What should I check when buying second-hand furniture?"],
  ["Find work", "How can I find English-friendly jobs in Finland?"],
  ["Housing", "What should I check before renting a home in Finland?"],
  ["Activities", "How can I find local activities and meet people?"],
  ["Free items", "Are there free items shared by the Unify community?"],
];
function rotateWelcome() {
  let previous = -1;
  try {
    previous = Number(sessionStorage.getItem("unify-ai-welcome") ?? -1);
  } catch {}
  let index =
    crypto.getRandomValues(new Uint32Array(1))[0] % welcomeMessages.length;
  if (index === previous) index = (index + 1) % welcomeMessages.length;
  try {
    sessionStorage.setItem("unify-ai-welcome", String(index));
  } catch {}
  const heading = el("welcome").querySelector("h1"),
    intro = el("welcome").querySelector(".welcome-copy");
  heading.textContent = welcomeMessages[index][0];
  intro.textContent = welcomeMessages[index][1];
  const practicalPrompts = starterPrompts.filter(prompt => prompt[0] !== "studies");
  el("welcome")
    .querySelectorAll("[data-prompt]")
    .forEach((button, i) => {
      const [icon, title, description, prompt] =
        practicalPrompts[(index + i) % practicalPrompts.length];
      button.dataset.prompt = prompt;
      button.querySelector("strong").textContent = title;
      button.querySelector("small").textContent = description;
      const symbol = button.querySelector("span");
      symbol.replaceChildren(UnifyIcons.create(icon));
    });
  let topicIndex = crypto.getRandomValues(new Uint32Array(1))[0] % topicPrompts.length;
  try { const previousTopic = Number(sessionStorage.getItem("unify-ai-topics") ?? -1); if (topicIndex === previousTopic) topicIndex = (topicIndex + 1) % topicPrompts.length; sessionStorage.setItem("unify-ai-topics", String(topicIndex)); } catch {}
  document.querySelectorAll('.topic-scroll [data-prompt]:not([data-future])').forEach((button, i) => {
    const [label, prompt] = topicPrompts[(topicIndex + i) % topicPrompts.length]; button.textContent = label; button.dataset.prompt = prompt;
  });
}
rotateWelcome();
let ideasPaused = matchMedia("(prefers-reduced-motion: reduce)").matches,
  welcomeTimer = null;
try {
  const stored = sessionStorage.getItem("unify-ai-ideas-paused");
  if (stored !== null) ideasPaused = stored === "true";
} catch {}
function updateIdeaControls() {
  el("pauseIdeas").textContent = ideasPaused ? "Resume ideas" : "Pause ideas";
  el("pauseIdeas").setAttribute("aria-pressed", String(ideasPaused));
}
function scheduleIdeas() {
  clearInterval(welcomeTimer);
  welcomeTimer = null;
  if (ideasPaused || document.visibilityState !== "visible") return;
  welcomeTimer = setInterval(() => {
    if (
      busy ||
      history.length ||
      el("welcome").hidden ||
      input.value.trim() ||
      document.activeElement === input ||
      el("welcome").contains(document.activeElement) ||
      [...el("welcome").querySelectorAll("[data-prompt]")].some((card) =>
        card.matches(":hover"),
      )
    )
      return;
    rotateWelcome();
  }, 35000);
}
el("refreshIdeas").onclick = () => {
  if (!busy && !history.length) rotateWelcome();
};
el("pauseIdeas").onclick = () => {
  ideasPaused = !ideasPaused;
  try {
    sessionStorage.setItem("unify-ai-ideas-paused", String(ideasPaused));
  } catch {}
  updateIdeaControls();
  scheduleIdeas();
};
updateIdeaControls();
scheduleIdeas();
document.addEventListener("visibilitychange", scheduleIdeas);
window.addEventListener("pageshow", scheduleIdeas);
window.addEventListener("pagehide", () => clearInterval(welcomeTimer));
function scrollToLatest() {
  if (restoringChat) return;
  el("conversation").scrollTo({
    top: el("conversation").scrollHeight,
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}
function addMessage(role, text, actions = []) {
  const article = document.createElement("article");
  article.className = `message ${role}`;
  const avatar = document.createElement("span");
  avatar.className = "message-avatar";
  avatar.textContent = "✦";
  avatar.setAttribute("aria-hidden", "true");
  const content = document.createElement("div");
  content.className = "message-content";
  const label = document.createElement("p");
  label.className = "message-label";
  label.textContent = role === "user" ? "You" : "UnifyAI";
  const body = document.createElement("div");
  body.className = "message-body";
  body.textContent = text;
  content.append(label, body);
  if (Array.isArray(actions)) {
    const buttons = document.createElement("div");
    buttons.className = "response-actions";
    for (const action of actions.slice(0, 3)) {
      if (typeof action !== "string" || action.length > 200) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = action;
      button.onclick = () => send(action);
      buttons.append(button);
    }
    content.append(buttons);
  }
  article.append(avatar, content);
  messages.append(article);
  scrollToLatest();
  return article;
}
function renderAssistant(data) {
    const reply = addMessage("assistant", UnifyAIText.normaliseReply(data.reply), data.suggested_actions);
    if (Array.isArray(data.sources) && data.sources.length) {
      const sources = document.createElement("div");
      sources.className = "source-links";
      const label = document.createElement("strong");
      label.textContent = "Related Unify sources";
      sources.append(label);
      for (const source of data.sources.slice(0, 6)) {
        if (
          typeof source.url !== "string" ||
          !(
            /^\/dashboard\.html#(?:post=[a-f0-9]{32}|studies)$/.test(
              source.url,
            ) ||
            /^https:\/\/tyomarkkinatori\.fi\/en\/personal-customers\/vacancies\/[a-f0-9-]{36}(?:\/en)?$/.test(
              source.url,
            )
          ) ||
          typeof source.title !== "string"
        )
          continue;
        const a = document.createElement("a");
        a.href = source.url;
        a.textContent = source.title;
        sources.append(a);
      }
      reply.querySelector(".message-content").append(sources);
    }

    return reply;
}
function setBusy(value) {
  busy = value;
  el("send").disabled = value;
  el("voice").disabled = value;
  el("newChat").disabled = value;
  el("sidebarNewChat").disabled = value;
  document
    .querySelectorAll("[data-prompt],.response-actions button")
    .forEach((button) => (button.disabled = value));
  messages.setAttribute("aria-busy", String(value));
  document.querySelectorAll(".history-item,.history-more").forEach(button => button.disabled = value && !loadingChat);
}
async function send(text) {
  text = text.trim();
  if (busy || !text) return;
  if (text.length > 4000) {
    status.textContent = "Please keep your message under 4,000 characters.";
    return;
  }
  el("welcome").hidden = true;
  addMessage("user", text);
  input.value = "";
  input.style.height = "auto";
  setBusy(true);
  status.textContent = "UnifyAI is thinking…";
  const pending = addMessage("pending", "Thinking through your next step…");
  controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const data = await UnifyAccount.request(
      "chat",
      {
        message: text,
        thread_id: threadId,
        current_module: moduleName,
        history: history.slice(-6).map((item) => ({
          ...item,
          text: [...item.text].slice(0, 1000).join(""),
        })),
      },
      controller.signal,
    );
    if (
      typeof data.reply !== "string" ||
      !data.reply.trim() ||
      data.reply.length > 30000
    )
      throw Error("format");
    pending.remove();
    renderAssistant(data);
    if (data.saved && data.thread_id) {
      if (!threadId) activeThreadTitle = [...text].slice(0, 60).join("");
      threadId = data.thread_id;
      setThreadUrl(threadId);
      await refreshHistory().catch(() => { status.textContent = "Reply saved. History list could not refresh."; });
    }
    history.push(
      { sender: "user", text },
      { sender: "assistant", text: data.reply },
    );
    history = history.slice(-6);
    if (typeof data.category === "string") moduleName = data.category;
    if (voiceInteraction && window.speechSynthesis) {
      const speech = new SpeechSynthesisUtterance(data.reply);
      speech.lang = "en-GB";
      window.speechSynthesis.speak(speech);
    }
    status.textContent = "";
  } catch (error) {
    pending.remove();
    addMessage(
      "error",
      error.name === "AbortError"
        ? "That took longer than expected. Please try again."
        : error.status === 401
          ? "Please sign in again to continue your saved conversation."
          : error.status ? error.message : "UnifyAI is temporarily unavailable. Please try again shortly.",
    );
    status.textContent =
      "The reply could not be confirmed. Reopen this chat from History before retrying.";
    input.value = text;
  } finally {
    clearTimeout(timeout);
    controller = null;
    setBusy(false);
    voiceInteraction = false;
    input.focus();
  }
}
el("chatForm").addEventListener("submit", (event) => {
  event.preventDefault();
  voiceInteraction = false;
  send(input.value);
});
document.querySelectorAll("[data-prompt]").forEach((button) =>
  button.addEventListener("click", () => {
    voiceInteraction = false;
    send(button.dataset.prompt);
  }),
);
input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 160) + "px";
});
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    voiceInteraction = false;
    send(input.value);
  }
});
function startNewChat({restoreDraft = false, navigate = true} = {}) {
  if (busy) return;
  const previous = restoreDraft ? threadViews.get("new") : null;
  saveThreadView();
  history = [];
  threadId = "";
  activeThreadTitle = "New conversation";
  if (!restoreDraft) threadViews.delete("new");
  setThreadUrl("", navigate);
  closeHistoryDrawer();
  renderHistory();
  moduleName = "general";
  messages.replaceChildren();
  el("welcome").hidden = false;
  rotateWelcome();
  status.textContent = "New conversation started.";
  el("conversation").scrollTop = previous?.scroll || 0;
  input.value = previous?.draft || "";
  input.style.height = "auto";
  input.dispatchEvent(new Event("input"));
  window.speechSynthesis?.cancel();
  input.focus();
}
el("newChat").onclick = () => startNewChat();
el("sidebarNewChat").onclick = () => el("newChat").click();
el("openHistory").onclick = () => {
  if (isDesktopHistory()) { desktopHistoryOpen = !desktopHistoryOpen; syncHistoryLayout(); }
  else { if (!el("historyDialog").open) el("historyDialog").showModal(); syncHistoryLayout(); el("closeHistory").focus(); }
  if ((!isDesktopHistory() || desktopHistoryOpen) && historyOwner) refreshHistory().catch(() => { el("historyHint").textContent = "Could not refresh history. Try opening it again."; });
};
el("closeHistory").onclick = () => closeHistory(true);
el("moreHistory").onclick = async () => {
  if (busy) return; el("moreHistory").disabled = true;
  try { await refreshHistory(true); } catch { el("historyHint").textContent = "Could not load more conversations. Try again."; } finally { el("moreHistory").disabled = false; }
};
let historySearchTimer;
el("historySearch").addEventListener("input", () => {
  clearTimeout(historySearchTimer); historyQuery = el("historySearch").value.trim(); historyListVersion++;
  historySearchTimer = setTimeout(() => refreshHistory().catch(() => { el("historyHint").textContent = "Search is unavailable. Try again."; }), 300);
});
window.addEventListener("popstate", () => {
  const id = new URL(location.href).searchParams.get("chat");
  if (busy && !loadingChat) { setThreadUrl(threadId); return; }
  if (historyOwner && /^[a-f0-9]{32}$/.test(id || "")) openSavedChat(id, {navigate:false});
  else if (!id) {
    if (loadingChat) { chatLoadVersion++; historyLoadController?.abort(); loadingChat = false; loadingThreadId = ""; setBusy(false); }
    startNewChat({restoreDraft:true,navigate:false});
  }
});
async function syncHistoryAccount() {
  const data = await UnifyAccount.session(); const owner = data.user?.id || "";
  if (owner !== historyOwner) {
    historyOwner = owner; threadId = ""; history = []; savedThreads = []; moreThreads = false;
    threadViews.clear(); historyListVersion++; chatLoadVersion++; historyLoadController?.abort(); loadingChat = false; loadingThreadId = ""; activeThreadTitle = "New conversation";
    historyQuery = ""; el("historySearch").value = ""; input.value = "";
    messages.replaceChildren(); el("welcome").hidden = false;
  }
  await refreshHistory();
}
setBusy(true);
syncHistoryAccount().then(async () => {
  const requested = new URL(location.href).searchParams.get("chat");
  setBusy(false);
  if (historyOwner && /^[a-f0-9]{32}$/.test(requested || "")) await openSavedChat(requested, {navigate:false});
}).catch(() => { status.textContent = "Account history is unavailable. Refresh before continuing."; }).finally(() => { setBusy(false); notifyParent({ type: "unify:ready" }); });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !busy) syncHistoryAccount().catch(() => { status.textContent = "Could not refresh account history."; });
});
if (recognition) {
  recognition.lang = "en-GB";
  recognition.continuous = false;
  recognition.interimResults = false;
  el("voice").hidden = false;
  el("voice").onclick = () => {
    if (busy) return;
    if (el("voice").getAttribute("aria-pressed") === "true") {
      recognition.stop();
      return;
    }
    window.speechSynthesis?.cancel();
    try {
      recognition.start();
    } catch {
      status.textContent =
        "Voice input could not start. You can type your question instead.";
    }
  };
  recognition.onstart = () => {
    el("voice").setAttribute("aria-pressed", "true");
    status.textContent = "Listening. Tap the microphone again to stop.";
  };
  recognition.onend = () => {
    el("voice").setAttribute("aria-pressed", "false");
    if (!busy) status.textContent = "";
  };
  recognition.onerror = () => {
    el("voice").setAttribute("aria-pressed", "false");
    status.textContent =
      "Voice input is unavailable. You can type your question instead.";
  };
  recognition.onresult = (event) => {
    voiceInteraction = true;
    send(event.results[0][0].transcript);
  };
}
const starter = new URLSearchParams(location.search).get("prompt");
if (starter && starter.length <= 4000) input.value = starter;
window.addEventListener("message", (event) => {
  const parentOrigin = new URL(
    window.UNIFY_LINKS?.jobs || "https://unifyjobs.ghanti.org/", location.href,
  ).origin;
  if (
    event.source !== parent ||
    ![location.origin, parentOrigin].includes(event.origin) ||
    event.data?.type !== "unify:opened"
  )
    return;
  if (!busy && !history.length) rotateWelcome();
});

// Context is a reviewable user question, never a hidden system instruction.
window.addEventListener("message", (event) => {
  if (!embedded || event.source !== parent || event.origin !== location.origin || event.data?.type !== "unify:context") return;
  if (busy) { notifyParent({ type: "unify:context-busy" }); return; }
  const prompt = event.data.prompt;
  if (typeof prompt !== "string" || new TextEncoder().encode(prompt).length > 3900) return;
  el("newChat").click();
  input.value = prompt;
  input.dispatchEvent(new Event("input"));
  status.textContent = "Listing added. Review your question, then send when ready.";
});
if (embedded) document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !el("historyDialog").open) notifyParent({ type: "unify:close" });
});

// Visual viewport sizing keeps the composer within the visible phone screen when a keyboard opens.
function updatePhoneViewport() {
  if (window.visualViewport && window.matchMedia("(max-width: 999px)").matches)
    document.documentElement.style.setProperty("--ai-viewport-height", window.visualViewport.height + "px");
  else document.documentElement.style.removeProperty("--ai-viewport-height");
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 160) + "px";
}
window.visualViewport?.addEventListener("resize", updatePhoneViewport);
window.addEventListener("resize", updatePhoneViewport);
updatePhoneViewport();
