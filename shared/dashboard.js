"use strict";
const $ = (id) => document.getElementById(id);
const services = {
  studies: {
    name: "My studies",
    icon: "",
    description:
      "View the academic preview and ask about example schedules, classrooms, and course results.",
    cta: "Open My studies",
  },
  jobs: {
    name: "Jobs & gigs",
    icon: "⌕",
    description:
      "Discover English-friendly opportunities and work shared by your community.",
    cta: "Find your next opportunity",
  },
  ai: {
    name: "UnifyAI",
    icon: "✦",
    description:
      "Practical guidance for work, study, and everyday life in Finland.",
    cta: "Start a conversation",
  },
  housing: {
    name: "Housing Help",
    icon: "⌂",
    description:
      "Share available rooms, look for a place, and ask about settling in.",
    cta: "Explore housing",
  },
  forum: {
    name: "Student Forums",
    icon: "☏",
    description:
      "Ask a question, share an experience, or help someone find their feet.",
    cta: "Join the conversation",
  },
  market: {
    name: "Buy & Sell",
    icon: "▧",
    description:
      "Buy or sell second-hand books, furniture, and everyday items.",
    cta: "Browse the marketplace",
  },
  activities: {
    name: "Clubs & Activities",
    icon: "☀",
    description:
      "Explore activities through sports, hobbies, and student meetups.",
    cta: "Find an activity",
  },
  freecycle: {
    name: "Freecycle",
    icon: "♧",
    description:
      "Useful to someone new. Give away items or find something you need.",
    cta: "Explore free items",
  },
  rentals: {
    name: "Student Rentals",
    icon: "◷",
    description:
      "Request equipment rentals. Request equipment for the days you need it.",
    cta: "Browse rentals",
  },
  health: {
    name: "Health & essentials",
    icon: "♡",
    description:
      "Find official starting points for healthcare, transport, and life in Finland.",
    cta: "Find practical support",
  },
  gigs: {
    name: "Community gigs",
    icon: "⌕",
    description:
      "Share short-term work opportunities. Check terms directly with the author.",
    cta: "Browse gigs",
  },
};
let user = null,
  route = "home",
  posts = [],
  offset = 0,
  loadVersion = 0,
  activePost = null,
  editingId = null,
  activeRequest = null,
  ready = false;
let replyParent = "",
  editingComment = "",
  threadComments = [],
  reportingComment = "";
let tabTransition = null;
const kindRoutes = [
  "housing",
  "forum",
  "market",
  "activities",
  "freecycle",
  "rentals",
  "gigs",
];
function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = String(text);
  if (className) element.className = className;
  return element;
}
function button(text, handler, className = "secondary-button") {
  const element = node("button", text, className);
  element.type = "button";
  element.onclick = () => run(element, handler);
  return element;
}
function link(text, href, className) {
  const element = node("a", text, className);
  element.href = href;
  return element;
}
function status(text, error = false) {
  $("dashStatus").textContent = text;
  $("dashStatus").className = "dash-status" + (error ? " error" : "");
}
async function run(control, handler) {
  if (control.disabled) return;
  control.disabled = true;
  try {
    await handler();
  } catch (error) {
    if ($("detailDialog").open) $("detailStatus").textContent = error.message;
    else status(error.message, true);
  } finally {
    control.disabled = false;
  }
}
function needUser() {
  if (user) return true;
  status("Sign in to post, save, join activities, or send a request.");
  location.hash = "profile";
  return false;
}
function dateLabel(value) {
  return new Date(
    typeof value === "number" ? value * 1000 : value,
  ).toLocaleString("en-GB", {
    timeZone: "Europe/Helsinki",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
function priceLabel(post) {
  if (post.kind === "freecycle") return "Free to a new home";
  if (["forum", "activities"].includes(post.kind)) return "";
  return (
    new Intl.NumberFormat("en-FI", {
      style: "currency",
      currency: "EUR",
    }).format(Number(post.price_cents) / 100) +
    (post.kind === "rentals" ? " / day" : "")
  );
}
function empty(title, description, target = $("postGrid")) {
  const box = node("div", undefined, "empty-state");
  box.append(node("span", "✦"), node("h2", title), node("p", description));
  target.replaceChildren(box);
}
for (const key of Object.keys(services).filter((key) => key !== "gigs")) {
  const service = services[key];
  const card = link("", `#${key}`, "ecosystem-card");
  const icon = node("span", undefined, "service-icon");
  icon.setAttribute("aria-hidden", "true");
  icon.append(UnifyIcons.create(key));
  card.append(
    icon,
    node("h3", service.name),
    node("p", service.description),
    node("span", service.cta, "service-cta"),
  );
  $("ecosystemGrid").append(card);
}
function updateAccount() {
  $("accountName").textContent = user
    ? `Welcome, ${user.name.split(" ")[0]}`
    : "";
  $("accountButton").textContent = user ? "My account" : "Sign in";
  $("accountButton").href = user ? "#profile" : "/auth.html";
  $("moderationNav").hidden = !user?.is_admin;
  if (user) {
    $("greeting").replaceChildren(
      node("span", `Welcome, ${user.name.split(" ")[0]}.`),
      document.createElement("br"),
      document.createTextNode("Your dashboard"),
    );
  }
}
async function loadPosts(append = false) {
  const version = ++loadVersion;
  $("loadMore").disabled = true;
  if (!append) {
    posts = [];
    offset = 0;
    empty("Finding your community…", "Loading posts from Unify.");
  }
  try {
    const data = await UnifyAccount.request("posts", {
      kind: kindRoutes.includes(route) ? route : "",
      view: ["saved", "mine"].includes(route) ? route : "",
      search: $("postSearch").value,
      city: $("citySearch").value,
      sort: $("postSort").value,
      offset,
    });
    if (version !== loadVersion) return;
    posts = append ? [...posts, ...data.posts] : data.posts;
    offset = posts.length;
    renderPosts();
    $("loadMore").hidden = !data.has_more;
  } catch (error) {
    if (version !== loadVersion) return;
    empty("Couldn’t load your community.", error.message);
    $("loadMore").hidden = true;
  } finally {
    if (version === loadVersion) $("loadMore").disabled = false;
  }
}
function renderPosts() {
  $("postGrid").replaceChildren();
  if (!posts.length) {
    empty(
      route === "saved"
        ? "Save posts for later."
        : "Be the first to start something.",
      route === "saved"
        ? "Save a post to find it here later."
        : "There are no posts in this view yet. Try another search or share something useful.",
    );
    return;
  }
  for (const post of posts) {
    const card = node("article", undefined, "post-card");
    const meta = node("div", undefined, "post-meta");
    meta.append(
      node("span", services[post.kind]?.name || post.kind, "post-kind"),
      node("span", post.city || "Location not specified"),
    );
    if (post.state !== "active")
      meta.append(node("span", post.state, "post-state"));
    const title = node("h2");
    title.append(button(post.title, () => showPost(post), ""));
    card.append(
      meta,
      title,
      node(
        "p",
        post.body.length > 180 ? post.body.slice(0, 180) + "…" : post.body,
        "post-summary",
      ),
    );
    const price = priceLabel(post);
    if (price) card.append(node("p", price, "post-price"));
    if (post.event_at)
      card.append(
        node(
          "p",
          post.event_at.replace("T", " · ") + " · Helsinki time",
          "post-summary",
        ),
      );
    const footer = node("div", undefined, "post-card-footer");
    footer.append(
      node(
        "small",
        `${post.author} · ${Number(post.replies)} replies${post.kind === "activities" ? " · " + Number(post.attendees) + " joining" : ""}`,
      ),
    );
    const actions = node("div", undefined, "detail-actions");
    if (post.kind === "forum" && post.state === "active")
      actions.append(voteControls(post, "post"));
    if (post.kind !== "forum" && post.state === "active") actions.append(likePostButton(post));
    actions.append(button("View post", () => showPost(post)));
    if (user?.id === post.owner_id && ["active", "closed"].includes(post.state)) {
      const tools = node("div", undefined, "post-owner-tools");
      tools.setAttribute("role", "group");
      tools.setAttribute("aria-label", "Manage your post");
      if (post.state === "active") {
        const edit = button("Edit", () => openEditor(post), "post-edit-link");
        edit.setAttribute("aria-label", "Edit post: " + post.title);
        tools.append(edit);
      }
      const remove = button("Delete", () => confirmPostDeletion(post), "delete-post-link");
      remove.setAttribute("aria-label", "Delete post: " + post.title);
      tools.append(remove);
      actions.append(tools);
    }
    if (post.state === "active") {
      const save = button(
        Number(post.saved) ? "♥" : "♡",
        async () => {
          if (!needUser()) return;
          await UnifyAccount.request("save", {
            id: post.id,
            enabled: !Number(post.saved),
          });
          await loadPosts();
        },
        "save-post",
      );
      save.setAttribute(
        "aria-label",
        (Number(post.saved) ? "Unsave " : "Save ") + post.title,
      );
      save.setAttribute("aria-pressed", String(Boolean(Number(post.saved))));
      actions.append(save);
    }
    if (user && user.id !== post.owner_id && post.state === "active") {
      const messageAuthor = button("Connect / message", () => window.UnifySocial.connect({id:post.owner_id,name:post.author}), "post-edit-link");
      actions.append(messageAuthor);
    }
    if (user && post.kind === "activities" && (user.id === post.owner_id || Number(post.joined)))
      actions.append(button("Group chat", () => window.UnifySocial.openActivity(post.id), "post-edit-link"));
    footer.append(actions);
    card.append(footer);
    $("postGrid").append(card);
  }
}
function openEditor(post = null) {
  if (!needUser()) return;
  editingId = post?.id || null;
  $("postForm").reset();
  $("postFormStatus").textContent = "";
  $("postDialogTitle").textContent = post
    ? "Edit your post"
    : "Share with your community";
  $("publishPost").textContent = post ? "Save changes" : "Publish post";
  $("postKind").value =
    post?.kind || (kindRoutes.includes(route) ? route : "forum");
  $("postKind").disabled = Boolean(post);
  $("postTitle").value = post?.title || "";
  $("postBody").value = post?.body || "";
  $("postCity").value = post?.city || user.city || "";
  $("postPrice").value = post ? Number(post.price_cents) / 100 : 0;
  $("postEvent").value = post?.event_at || "";
  updatePostFields();
  $("postDialog").showModal();
}
function updatePostFields() {
  const kind = $("postKind").value;
  $("priceField").hidden = ["forum", "activities", "freecycle"].includes(kind);
  $("eventField").hidden = kind !== "activities";
  $("postEvent").required = kind === "activities";
  $("priceUnit").textContent = kind === "rentals" ? "per day" : "";
}
$("postKind").onchange = updatePostFields;
$("createPost").onclick = () => openEditor();
$("postForm").onsubmit = async (event) => {
  event.preventDefault();
  const submit = $("publishPost");
  submit.disabled = true;
  $("postFormStatus").textContent = "";
  try {
    await UnifyAccount.request(editingId ? "post-edit" : "post-create", {
      ...(editingId ? { id: editingId } : {}),
      kind: $("postKind").value,
      title: $("postTitle").value,
      body: $("postBody").value,
      city: $("postCity").value,
      price_cents: Math.round(Number($("postPrice").value) * 100),
      event_at: $("postEvent").value,
    });
    $("postDialog").close();
    status(
      editingId
        ? "Your post has been updated."
        : "Your post is now in the community.",
    );
    if (!kindRoutes.includes(route) && !["saved", "mine"].includes(route))
      location.hash = $("postKind").value;
    else await loadPosts();
  } catch (error) {
    $("postFormStatus").textContent = error.message;
  } finally {
    submit.disabled = false;
  }
};
function confirmPostDeletion(post) {
  if (user?.id !== post.owner_id || !["active", "closed"].includes(post.state)) return;
  activePost = post;
  $("deletePostName").textContent = post.title;
  $("deletePostError").textContent = "";
  $("deletePostDialog").showModal();
}
async function showPost(post) {
  resetReply();
  threadComments = [];
  activePost = post;
  $("detailStatus").textContent = "";
  $("detailTitle").textContent = post.title;
  $("detailContent").replaceChildren(
    node(
      "p",
      `${post.author} · ${post.city || "Location not specified"}`,
      "detail-byline",
    ),
    node("p", post.body, "post-full-body"),
  );
  const price = priceLabel(post);
  if (price) $("detailContent").append(node("p", price, "post-price"));
  if (post.event_at)
    $("detailContent").append(
      node("p", post.event_at.replace("T", " · ") + " · Helsinki time"),
    );
  $("detailActions").replaceChildren();
  $("requestFormSection").hidden = true;
  $("commentForm").hidden = !user || post.state !== "active";
  $("commentText").value = "";
  $("requestMessage").value = "";
  $("rentalStart").value = "";
  $("rentalEnd").value = "";
  if (post.state === "active") {
    if (post.kind !== "forum") $("detailActions").append(likePostButton(post));
    if (post.kind === "forum")
      $("detailActions").append(voteControls(post, "post"));
    if (user?.id === post.owner_id) {
      $("detailActions").append(
        button("Edit post", () => {
          $("detailDialog").close();
          openEditor(post);
        }),
        button("Close post", async () => {
          await UnifyAccount.request("post-close", { id: post.id });
          $("detailDialog").close();
          status(
            "Your post is closed and no longer appears in public results.",
          );
          await loadPosts();
        }),
      );
    } else {
      if (post.kind === "activities")
        $("detailActions").append(
          button(
            Number(post.joined) ? "Leave activity" : "Join activity",
            async () => {
              if (!needUser()) {
                $("detailDialog").close();
                return;
              }
              await UnifyAccount.request("rsvp", {
                id: post.id,
                enabled: !Number(post.joined),
              });
              post.joined = Number(post.joined) ? 0 : 1;
              $("detailDialog").close();
              status(
                post.joined
                  ? "You joined this activity."
                  : "You left this activity.",
              );
              await loadPosts();
            },
          ),
        );
      if (
        ["housing", "market", "freecycle", "rentals", "gigs"].includes(
          post.kind,
        )
      )
        $("detailActions").append(
          button(
            post.kind === "rentals"
              ? "Request rental dates"
              : "Contact the author",
            () => {
              if (!needUser()) {
                $("detailDialog").close();
                return;
              }
              $("requestFormSection").hidden = false;
              $("rentalDates").hidden = post.kind !== "rentals";
              $("rentalStart").required = post.kind === "rentals";
              $("rentalEnd").required = post.kind === "rentals";
              $("requestMessage").focus();
            },
          ),
        );
      if (user)
        $("detailActions").append(button("Report post", () => openReport()));
    }
  }
  if (user?.id === post.owner_id && ["active", "closed"].includes(post.state))
    $("detailActions").append(button("Delete post", () => confirmPostDeletion(post), "delete-post-link"));
  if (user && user.id !== post.owner_id && post.state === "active")
    $("detailActions").append(button("Connect / message " + post.author, () => {
      $("detailDialog").close();
      window.UnifySocial.connect({id:post.owner_id,name:post.author});
    }));
  if (user && post.kind === "activities" && (user.id === post.owner_id || Number(post.joined)))
    $("detailActions").append(button("Open activity chat", async () => {
      $("detailDialog").close();
      await window.UnifySocial.openActivity(post.id);
    }));
  if (!user)
    $("detailActions").append(
      link("Sign in to join in", "/auth.html", "account-link"),
    );
  if (!$("detailDialog").open) $("detailDialog").showModal();
  await loadComments(post.id);
}
function likePostButton(post) {
  const control = button("", async () => {
    if (!needUser()) return;
    const result = await UnifyAccount.request("post-vote", {id:post.id,value:Number(post.my_vote)===1?0:1});
    post.my_vote=result.my_vote;post.score=result.score;refresh();
  }, "post-like-button");
  function refresh() {
    control.textContent=(Number(post.my_vote)===1?"Liked":"Like")+(Number(post.score)>0?" "+Number(post.score):"");
    control.setAttribute("aria-label",(Number(post.my_vote)===1?"Unlike ":"Like ")+post.title);
    control.setAttribute("aria-pressed",String(Number(post.my_vote)===1));
  }
  refresh();return control;
}
function voteControls(item, type) {
  const group = node("div", undefined, "vote-controls");
  const score = node("span", Number(item.score) || 0, "vote-score");
  score.setAttribute("aria-live", "polite");
  const up = button("↑", () => vote(1), "vote-button"),
    down = button("↓", () => vote(-1), "vote-button");
  function refresh() {
    up.setAttribute("aria-pressed", String(Number(item.my_vote) === 1));
    down.setAttribute("aria-pressed", String(Number(item.my_vote) === -1));
    score.textContent = String(Number(item.score) || 0);
  }
  async function vote(value) {
    if (!needUser()) {
      if ($("detailDialog").open) $("detailDialog").close();
      return;
    }
    up.disabled = true;
    down.disabled = true;
    try {
      const result = await UnifyAccount.request(type + "-vote", {
        id: item.id,
        value: Number(item.my_vote) === value ? 0 : value,
      });
      item.score = result.score;
      item.my_vote = result.my_vote;
      refresh();
    } finally {
      up.disabled = false;
      down.disabled = false;
    }
  }
  up.setAttribute(
    "aria-label",
    "Upvote " + (type === "post" ? item.title : "reply by " + item.author),
  );
  down.setAttribute(
    "aria-label",
    "Downvote " + (type === "post" ? item.title : "reply by " + item.author),
  );
  group.append(up, score, down);
  refresh();
  return group;
}
function resetReply() {
  replyParent = "";
  editingComment = "";
  $("commentText").value = "";
  $("commentLabel").textContent = "Add a public reply";
  $("submitComment").textContent = "Post reply";
  $("cancelReply").hidden = true;
}
function startReply(comment, edit = false) {
  if (!needUser()) return;
  replyParent = edit ? "" : comment.id;
  editingComment = edit ? comment.id : "";
  $("commentLabel").textContent = edit
    ? "Edit your reply"
    : "Reply to " + comment.author;
  $("commentText").value = edit ? comment.body : "";
  $("submitComment").textContent = edit ? "Save reply" : "Post reply";
  $("cancelReply").hidden = false;
  $("commentText").focus();
}
function openReport(commentId = "") {
  reportingComment = commentId;
  $("reportReason").value = "";
  $("reportStatus").textContent = "";
  $("reportTitle").textContent = commentId ? "Report a reply" : "Report a post";
  $("reportDialog").showModal();
}
function renderComments() {
  $("commentList").replaceChildren();
  if (!threadComments.length) {
    $("commentList").append(
      node("p", "No replies yet. Add a question or response.", "form-hint"),
    );
    return;
  }
  const children = new Map(),
    seen = new Set();
  for (const comment of threadComments) {
    const key = comment.parent_id || "";
    if (!children.has(key)) children.set(key, []);
    children.get(key).push(comment);
  }
  const append = (comment, container, depth) => {
    if (seen.has(comment.id)) return;
    seen.add(comment.id);
    const item = node("article", undefined, "comment threaded-comment");
    item.dataset.depth = String(Math.min(depth, 4));
    const head = node("div", undefined, "comment-head");
    head.append(
      node(
        "strong",
        Number(comment.deleted) ? "Reply removed" : comment.author,
      ),
      node(
        "small",
        dateLabel(Number(comment.created_at)) +
          (Number(comment.updated_at) && !Number(comment.deleted)
            ? " · edited"
            : ""),
      ),
    );
    item.append(head, node("p", comment.body));
    if (!Number(comment.deleted) && activePost.state === "active") {
      const actions = node("div", undefined, "comment-actions");
      actions.append(voteControls(comment, "comment"));
      if (user) {
        actions.append(
          button("Reply", () => startReply(comment), "text-action"),
        );
        if (user.id === comment.user_id)
          actions.append(
            button("Edit", () => startReply(comment, true), "text-action"),
          );
        if (user.id === comment.user_id || user.is_admin)
          actions.append(
            button(
              "Remove",
              async () => {
                await UnifyAccount.request("comment-delete", {
                  id: comment.id,
                });
                await loadComments(activePost.id);
              },
              "text-action",
            ),
          );
        else
          actions.append(
            button("Report", () => openReport(comment.id), "text-action"),
          );
      }
      item.append(actions);
    }
    container.append(item);
    const replies = node("div", undefined, "thread-children");
    item.append(replies);
    let nested = children.get(comment.id) || [];
    if ($("replySort").value === "top")
      nested = [...nested].sort((a, b) => Number(b.score) - Number(a.score));
    for (const child of nested) append(child, replies, depth + 1);
  };
  const loadedIds = new Set(threadComments.map((comment) => comment.id));
  let roots = threadComments.filter(
    (comment) => !comment.parent_id || !loadedIds.has(comment.parent_id),
  );
  if ($("replySort").value === "top")
    roots = [...roots].sort((a, b) => Number(b.score) - Number(a.score));
  for (const comment of roots) append(comment, $("commentList"), 0);
}
async function loadComments(id, append = false) {
  if (!append) {
    threadComments = [];
    $("commentList").textContent = "Loading replies…";
  }
  $("moreReplies").disabled = true;
  try {
    const data = await UnifyAccount.request("post-details", {
      id,
      offset: append ? threadComments.length : 0,
    });
    if (activePost?.id !== id) return;
    threadComments = append
      ? [...threadComments, ...data.comments]
      : data.comments;
    renderComments();
    $("moreReplies").hidden = !data.has_more;
  } catch (error) {
    $("detailStatus").textContent = error.message;
  } finally {
    $("moreReplies").disabled = false;
  }
}
$("replySort").onchange = renderComments;
$("moreReplies").onclick = () => loadComments(activePost.id, true);
$("cancelReply").onclick = resetReply;
$("commentForm").onsubmit = async (event) => {
  event.preventDefault();
  if (!needUser()) return;
  await run(event.submitter, async () => {
    if (editingComment)
      await UnifyAccount.request("comment-edit", {
        id: editingComment,
        body: $("commentText").value,
      });
    else
      await UnifyAccount.request("comment", {
        id: activePost.id,
        body: $("commentText").value,
        parent_id: replyParent,
      });
    resetReply();
    await loadComments(activePost.id);
  });
};
$("requestForm").onsubmit = async (event) => {
  event.preventDefault();
  await run(event.submitter, async () => {
    await UnifyAccount.request("request", {
      id: activePost.id,
      message: $("requestMessage").value,
      start_date: $("rentalStart").value,
      end_date: $("rentalEnd").value,
    });
    $("requestFormSection").hidden = true;
    $("detailStatus").textContent =
      "Request sent. Follow its status in your Requests page.";
  });
};
$("reportForm").onsubmit = async (event) => {
  event.preventDefault();
  const submit = event.submitter;
  submit.disabled = true;
  try {
    await UnifyAccount.request("report", {
      id: activePost.id,
      reason:
        (reportingComment ? "Reply " + reportingComment + ": " : "") +
        $("reportReason").value,
    });
    $("reportDialog").close();
    $("detailStatus").textContent = "Report received for moderator review.";
  } catch (error) {
    $("reportStatus").textContent = error.message;
  } finally {
    submit.disabled = false;
  }
};
async function loadRequests() {
  $("requestList").textContent = "Loading your requests…";
  try {
    const data = await UnifyAccount.request("requests");
    $("requestList").replaceChildren();
    if (!data.requests.length) {
      empty(
        "No requests yet.",
        "Contact a listing author or share something of your own. Requests will appear here.",
        $("requestList"),
      );
      return;
    }
    for (const request of data.requests) {
      const owner = user.id === request.owner_id;
      const card = node("article", undefined, "request-card");
      card.append(
        node("h2", request.title),
        node("span", request.state, "request-state"),
        node("p", owner ? `From ${request.requester}` : `To ${request.owner}`),
        node("p", request.message),
      );
      if (request.start_date)
        card.append(node("p", `${request.start_date} to ${request.end_date}`));
      card.append(node("small", dateLabel(Number(request.created_at))));
      const actions = node("div", undefined, "request-actions");
      const reply = async (state) => {
        await UnifyAccount.request("request-reply", { id: request.id, state });
        status("Request updated.");
        await loadRequests();
      };
      if (owner && request.state === "pending")
        actions.append(
          button("Accept request", () => reply("accepted")),
          button("Decline", () => reply("declined")),
        );
      if (!owner && ["pending", "accepted"].includes(request.state))
        actions.append(button("Cancel request", () => reply("cancelled")));
      actions.append(button("Open conversation", () => openThread(request)));
      card.append(actions);
      $("requestList").append(card);
    }
  } catch (error) {
    $("requestList").textContent = error.message;
  }
}
function renderThread(data) {
  $("threadMessages").replaceChildren();
  for (const message of data.messages) {
    const item = node("div", undefined, "comment");
    item.append(
      node("strong", message.author),
      node("p", message.body),
      node("small", dateLabel(Number(message.created_at))),
    );
    $("threadMessages").append(item);
  }
  $("threadForm").hidden = !data.open;
  if (!data.messages.length)
    $("threadMessages").append(
      node(
        "p",
        "No follow-up messages yet. Your original request is visible on the Requests page.",
        "form-hint",
      ),
    );
}
async function openThread(request) {
  activeRequest = request.id;
  $("threadTitle").textContent = request.title;
  $("threadStatus").textContent = "";
  $("threadText").value = "";
  const data = await UnifyAccount.request("request-thread", { id: request.id });
  renderThread(data);
  $("threadDialog").showModal();
}
$("threadForm").onsubmit = async (event) => {
  event.preventDefault();
  const submit = event.submitter;
  submit.disabled = true;
  try {
    const data = await UnifyAccount.request("request-message", {
      id: activeRequest,
      body: $("threadText").value,
    });
    $("threadText").value = "";
    $("threadStatus").textContent = "";
    renderThread(data);
  } catch (error) {
    $("threadStatus").textContent = error.message;
  } finally {
    submit.disabled = false;
  }
};
async function loadStudies() {
  $("studyContent").textContent = "Loading your study overview…";
  try {
    const data = await UnifyAccount.request("study-data");
    $("studyContent").replaceChildren();
    const note = node("div", undefined, "community-note");
    note.append(node("strong", data.source_label), node("p", data.notice));
    $("studyContent").append(note);
    const metrics = node("div", undefined, "study-metrics");
    for (const [title, value] of [
      ["Completed credits", data.completed_credits + " ECTS"],
      ["Average grade", Number(data.average_grade).toFixed(1) + "/5"],
      ["University connection", "Not connected"],
    ]) {
      const card = node("div", undefined, "study-metric");
      card.append(node("small", title), node("strong", value));
      metrics.append(card);
    }
    $("studyContent").append(metrics, node("h2", "Example schedule"));
    const list = node("div", undefined, "study-schedule");
    for (const event of data.schedule.slice(0, 6)) {
      const item = node("article", undefined, "study-event");
      item.append(
        node("strong", event.course),
        node("p", dateLabel(event.start) + " · " + event.room),
        node("small", event.location),
      );
      list.append(item);
    }
    $("studyContent").append(list, node("h2", "Example course results"));
    const table = node("table", undefined, "study-table");
    const head = node("thead"),
      header = node("tr");
    for (const label of ["Course", "ECTS", "Grade"]) {
      const th = node("th", label);
      th.scope = "col";
      header.append(th);
    }
    head.append(header);
    const tbody = node("tbody");
    for (const course of data.grades) {
      const row = node("tr");
      row.append(
        node("td", course.course),
        node("td", course.credits),
        node("td", course.grade + "/5"),
      );
      tbody.append(row);
    }
    table.append(head, tbody);
    $("studyContent").append(table);
  } catch (error) {
    $("studyContent").textContent = error.message;
  }
}
async function loadReports() {
  $("reportList").textContent = "Loading reports…";
  try {
    const data = await UnifyAccount.request("reports");
    $("reportList").replaceChildren();
    if (!data.reports.length)
      $("reportList").textContent = "No reported posts.";
    for (const report of data.reports) {
      const card = node("article", undefined, "request-card");
      card.append(
        node("h2", report.title),
        node("p", report.reason),
        node("small", "Post status: " + report.state),
      );
      if (report.state !== "hidden")
        card.append(
          button("Hide reported post", async () => {
            await UnifyAccount.request("moderate", { id: report.post_id });
            await loadReports();
          }),
        );
      $("reportList").append(card);
    }
    await window.UnifySocial.loadMessageReports();
  } catch (error) {
    $("reportList").textContent = error.message;
  }
}
function guestGate(section) {
  const box = node("div", undefined, "empty-state");
  box.append(
    node("span", "♡"),
    node("h2", "Sign in to use your account."),
    node(
      "p",
      "Sign in to save posts, share with the community, and manage your requests.",
    ),
    link("Sign in or create an account", "/auth.html", "account-link"),
  );
  section.replaceChildren(box);
}
async function navigate() {
  if (!ready) return;
  const deepLink = location.hash.slice(1);
  if (/^post=[a-f0-9]{32}$/.test(deepLink)) {
    try {
      const data = await UnifyAccount.request("post", {
        id: deepLink.slice(5),
      });
      history.replaceState(null, "", "#" + data.post.kind);
      await navigate();
      await showPost(data.post);
    } catch (error) {
      history.replaceState(null, "", "#home");
      await navigate();
      status(error.message, true);
    }
    return;
  }
  if (/^inbox=[a-f0-9]{32}$/.test(deepLink)) {
    history.replaceState(null, "", "#inbox");
    await navigate();
    if (user) await window.UnifySocial.openThread(deepLink.slice(6));
    return;
  }
  route = location.hash.slice(1) || "home";
  if (
    ![
      "home",
      "jobs",
      "ai",
      "health",
      "studies",
      "profile",
      "requests",
      "inbox",
      "connections",
      "notifications",
      "saved",
      "mine",
      "moderation",
      ...kindRoutes,
    ].includes(route)
  )
    route = "home";
  document.body.classList.toggle("view-inbox",route==="inbox");
  loadVersion++;
  tabTransition?.cancel();
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    tabTransition = $("dashboardMain").animate(
      [{ opacity: 0.72 }, { opacity: 1 }],
      { duration: 150, easing: "ease-out" },
    );
  }
  for (const id of [
    "overview",
    "board",
    "jobsSection",
    "aiSection",
    "resources",
    "requestsSection",
    "socialSection",
    "networkSection",
    "notificationsSection",
    "profileSection",
    "moderationSection",
    "studiesSection",
  ])
    $(id).hidden = true;
  document.querySelectorAll("[data-route]").forEach((item) => {
    if (item.dataset.route === route) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  if (route === "home") $("overview").hidden = false;
  else if (route === "jobs") $("jobsSection").hidden = false;
  else if (route === "ai") $("aiSection").hidden = false;
  else if (route === "health") $("resources").hidden = false;
  else if (route === "studies") {
    $("studiesSection").hidden = false;
    if (user) await loadStudies();
    else guestGate($("studyContent"));
  } else if (route === "profile") {
    $("profileSection").hidden = false;
    document.querySelectorAll(".profile-network-card").forEach(card=>card.hidden=!user);
    if (!user) {
      $("profileForm").hidden = true;
      if (!$("profileSection").querySelector(".empty-state")) {
        const box = node("div");
        guestGate(box);
        $("profileSection").append(box);
      }
    } else {
      $("profileForm").hidden = false;
      $("profileName").value = user.name;
      $("profileEmail").value = user.email;
      $("profileUniversity").value = user.university;
      $("profileCity").value = user.city;
      await window.UnifyNetwork.loadProfile();
    }
  } else if (route === "connections") {
    $("networkSection").hidden = false;
    await window.UnifyNetwork.show();
  } else if (route === "inbox") {
    $("socialSection").hidden = false;
    await window.UnifySocial.showInbox();
  } else if (route === "notifications") {
    $("notificationsSection").hidden = false;
    await window.UnifySocial.showNotifications();
  } else if (route === "requests") {
    $("requestsSection").hidden = false;
    if (user) await loadRequests();
    else guestGate($("requestList"));
  } else if (route === "moderation") {
    $("moderationSection").hidden = false;
    if (user?.is_admin) await loadReports();
    else $("reportList").textContent = "Administrator access is required.";
  } else {
    $("board").hidden = false;
    $("boardTitle").textContent =
      route === "saved"
        ? "Saved posts"
        : route === "mine"
          ? "Your posts"
          : services[route].name;
    $("boardDescription").textContent =
      route === "saved"
        ? "Posts you saved for another day."
        : route === "mine"
          ? "Manage your listings, conversations, and activities."
          : services[route].description;
    $("createPost").hidden = route === "saved";
    if (["saved", "mine"].includes(route) && !user) {
      guestGate($("postGrid"));
      $("loadMore").hidden = true;
    } else await loadPosts();
  }
}
$("applyFilters").onclick = () => loadPosts();
$("postSort").onchange = () => loadPosts();
$("postSearch").onkeydown = (event) => {
  if (event.key === "Enter") loadPosts();
};
$("citySearch").onkeydown = (event) => {
  if (event.key === "Enter") loadPosts();
};
$("loadMore").onclick = () => loadPosts(true);
window.addEventListener("hashchange", () => {
  status("");
  $("postSearch").value = "";
  $("citySearch").value = "";
  navigate();
});
document
  .querySelectorAll(".close-dialog")
  .forEach(
    (control) => (control.onclick = () => control.closest("dialog").close()),
  );
$("profileForm").onsubmit = async (event) => {
  event.preventDefault();
  await run(event.submitter, async () => {
    const data = await UnifyAccount.request("profile", {
      name: $("profileName").value,
      university: $("profileUniversity").value,
      city: $("profileCity").value,
    });
    user = data.user;
    window.UnifyNetwork.init(user);
    updateAccount();
    status("Your profile has been saved.");
  });
};
$("logout").onclick = () =>
  run($("logout"), async () => {
    await UnifyAccount.request("logout");
    location.assign("/auth.html");
  });
$("passwordResetLink").onclick = async (event) => {
  event.preventDefault();
  if (!user) return;
  try {
    await UnifyAccount.request("forgot", { email: user.email });
    status(
      "If eligible, a password reset link will arrive in your email shortly.",
    );
  } catch (error) {
    status(error.message, true);
  }
};
(async () => {
  if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
    const php = location.port === "8080" || location.port === "8081";
    const jobs = php ? "http://127.0.0.1:8080/" : "http://127.0.0.1:4173/";
    const ai = php ? "http://127.0.0.1:8081/" : "http://127.0.0.1:4174/";
    document
      .querySelectorAll("[data-jobs-url]")
      .forEach((a) => (a.href = jobs));
    document.querySelectorAll("[data-ai-url]").forEach((a) => (a.href = ai));
  }
  try {
    const data = await UnifyAccount.session();
    user = data.user;
  } catch {
    status(
      "Community services are not connected in this preview. You can still explore Jobs, AI, and the service overview.",
      true,
    );
  }
  updateAccount();
  window.UnifyNetwork.init(user);
  window.UnifySocial.init({user, openListing:openThread});
  ready = true;
  await navigate();
})();

$("keepPost").onclick = () => $("deletePostDialog").close();
$("confirmDeletePost").onclick = async () => {
  const post = activePost;
  if (!post || $("confirmDeletePost").disabled) return;
  $("confirmDeletePost").disabled = true;
  $("keepPost").disabled = true;
  $("deletePostError").textContent = "";
  try {
    await UnifyAccount.request("post-delete", {id: post.id});
    $("deletePostDialog").close();
    $("detailDialog").close();
    activePost = null;
    if (location.hash.startsWith("#post=")) location.hash = post.kind;
    await loadPosts();
    status("Your post has been deleted.");
  } catch (error) {
    $("deletePostError").textContent = error.message || "Could not delete the post. Please try again.";
  } finally {
    $("confirmDeletePost").disabled = false;
    $("keepPost").disabled = false;
  }
};
$("deletePostDialog").addEventListener("cancel", event => {
  if ($("confirmDeletePost").disabled) event.preventDefault();
});
