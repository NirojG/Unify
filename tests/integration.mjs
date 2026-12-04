import { testNetwork } from "./network.mjs";
import { testSocial } from "./social.mjs";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, readFile, readdir } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const php = process.env.UNIFY_TEST_PHP || path.join(root, ".local/php/php.exe");
await mkdir(path.join(root, ".local"), { recursive: true });
const local = await mkdtemp(path.join(root, ".local/test-"));
await mkdir(path.join(local, "mail"));
await mkdir(path.join(local, "sessions"));
const future = (days) =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const base = "http://127.0.0.1:8096";
const config = {
  base_url: base,
  dsn: `sqlite:${path.join(local, "test.sqlite")}`,
  allow_loopback_http: true,
  mail_transport: "file",
  mail_directory: path.join(local, "mail"),
  admin_emails: ["owner@example.test"],
};
const configFile = path.join(local, "config.php");
await writeFile(
  configFile,
  `<?php return json_decode(base64_decode('${Buffer.from(JSON.stringify(config)).toString("base64")}'),true);`,
);
const env = { ...process.env, UNIFY_AUTH_CONFIG: configFile };
const flags = [
  "-d",
  `extension_dir=${path.join(path.dirname(php), "ext")}`,
  "-d",
  "extension=pdo_sqlite",
  "-d",
  "extension=curl",
  ...(process.env.UNIFY_TEST_NO_GD ? [] : ["-d", "extension=gd"]),
  "-d",
  `session.save_path=${path.join(local, "sessions")}`,
];
const init = spawnSync(
  php,
  [...flags, path.join(root, "scripts/init-db.php")],
  { cwd: root, env, encoding: "utf8" },
);
assert.equal(init.status, 0, init.stderr || init.stdout);
const child = spawn(
  php,
  [
    ...flags,
    "-S",
    "127.0.0.1:8096",
    "-t",
    path.join(root, "apps/jobs"),
    path.join(root, "scripts/dev-router.php"),
  ],
  { cwd: root, env, stdio: "ignore" },
);
let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks++;
};
class Client {
  cookie = "";
  csrf = "";
  user = null;
  async call(action, body, options = {}) {
    const response = await fetch(base + "/auth/index.php?action=" + action, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...(body === undefined
          ? {}
          : {
              "Content-Type": "application/json",
              "X-CSRF-Token": this.csrf,
              Origin: options.origin || base,
            }),
        ...(options.headers || {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    const cookies = response.headers.getSetCookie();
    if (cookies.length)
      this.cookie = cookies.map((c) => c.split(";")[0]).join("; ");
    let data;
    try {
      data = response.headers.get("content-type")?.startsWith("image/") ? {image:Buffer.from(await response.arrayBuffer())} : await response.json();
    } catch {
      data = {};
    }
    if (data.csrf) this.csrf = data.csrf;
    if (data.user) this.user = data.user;
    return { status: response.status, data, headers: response.headers };
  }
}
async function tokenFor(email, purpose) {
  const files = await readdir(path.join(local, "mail"));
  for (const file of files) {
    const mail = JSON.parse(
      await readFile(path.join(local, "mail", file), "utf8"),
    );
    if (mail.to === email && mail.body.includes("?flow=" + purpose))
      return mail.body.match(/#token=([a-f0-9]{64})/)[1];
  }
  throw Error("Local test mail was not generated.");
}
const password = "A test-only passphrase 482! ";
async function register(client, email, name) {
  await client.call("session");
  const signup = await client.call("register", { email, name, password });
  assert.equal(signup.status, 200);
  return tokenFor(email, "verify");
}
try {
  let listening = false;
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(base + "/auth/index.php?action=session");
      listening = true;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  assert.ok(listening, "Test server did not start");
  const owner = new Client(),
    visitor = new Client(),
    third = new Client(),
    guest = new Client();
  const session = await owner.call("session");
  check(session.status === 200 && !session.data.user, "Guest session");
  check(
    /HttpOnly/i.test(session.headers.get("set-cookie") || "") &&
      /SameSite=Lax/i.test(session.headers.get("set-cookie") || ""),
    "Secure cookie options",
  );
  const missing = await owner.call(
    "register",
    { email: "owner@example.test", name: "Owner", password },
    { headers: { "X-CSRF-Token": "" } },
  );
  check(missing.status === 403, "Missing CSRF rejected");
  check(
    (
      await owner.call(
        "register",
        { email: "owner@example.test", name: "Owner", password },
        { origin: "https://other.example" },
      )
    ).status === 403,
    "Cross-origin mutation rejected",
  );
  const verification = await register(
    owner,
    "owner@example.test",
    "Test Owner",
  );
  check(
    (await owner.call("login", { email: "owner@example.test", password }))
      .status === 403,
    "Unverified email cannot sign in",
  );
  check(
    (await owner.call("verify", { token: verification })).status === 200,
    "Email verification",
  );
  check(
    (await owner.call("verify", { token: verification })).status === 422,
    "Verification token cannot be replayed",
  );
  const oldCsrf = owner.csrf;
  check(
    (await owner.call("login", { email: "owner@example.test", password }))
      .status === 200,
    "Email login preserves password whitespace",
  );
  check(owner.csrf !== oldCsrf, "CSRF and session rotate on login");
  const visitorToken = await register(
    visitor,
    "visitor@example.test",
    "Visitor",
  );
  await visitor.call("verify", { token: visitorToken });
  await visitor.call("login", { email: "visitor@example.test", password });
  const thirdToken = await register(third, "third@example.test", "Third");
  await third.call("verify", { token: thirdToken });
  await third.call("login", { email: "third@example.test", password });
  await guest.call("session");
  check(
    (
      await guest.call("post-create", {
        kind: "forum",
        title: "Hello",
        body: "Hello",
      })
    ).status === 401,
    "Guests cannot publish",
  );
  const ids = {};
  for (const kind of [
    "housing",
    "market",
    "forum",
    "activities",
    "freecycle",
    "rentals",
    "gigs",
  ]) {
    const result = await owner.call("post-create", {
      kind,
      title: "Test " + kind,
      body: "Helpful public test content.",
      city: "Helsinki",
      price_cents: 500,
      event_at: future(10) + "T16:30",
    });
    check(result.status === 200, kind + " publishes");
    ids[kind] = result.data.id;
  }
  const listing = await guest.call("posts", {});
  check(
    listing.data.posts.length === 7,
    "Posts persist and are visible to guests",
  );
  check(
    !JSON.stringify(listing.data).includes("owner@example.test") &&
      !JSON.stringify(listing.data).includes("password_hash"),
    "Public posts do not expose credentials or emails",
  );
  check(
    (await guest.call("posts", { kind: "freecycle" })).data.posts[0]
      .price_cents === 0,
    "Freecycle is always free",
  );
  check(
    (
      await visitor.call("post-edit", {
        id: ids.forum,
        kind: "forum",
        title: "Hijack",
        body: "No",
        city: "",
        price_cents: 0,
      })
    ).status === 403,
    "Cross-user post edit rejected",
  );
  check(
    (await visitor.call("post-close", { id: ids.forum })).status === 403,
    "Cross-user post closure rejected",
  );
  check(
    (await visitor.call("comment", { id: ids.forum, body: "A helpful reply." }))
      .status === 200,
    "Forum replies persist",
  );
  const details = await guest.call("post-details", { id: ids.forum });
  check(details.data.comments.length === 1, "Replies are readable");
  check(
    (await third.call("comment-delete", { id: details.data.comments[0].id }))
      .status === 403,
    "Cross-user reply deletion rejected",
  );
  const rootReply = details.data.comments[0].id;
  check(
    (await owner.call("post-vote", { id: ids.forum, value: 1 })).data.score ===
      1,
    "Post upvote persists",
  );
  check(
    (await owner.call("post-vote", { id: ids.forum, value: 1 })).data.score ===
      1,
    "Repeated post vote cannot inflate score",
  );
  check(
    (await visitor.call("post-vote", { id: ids.forum, value: -1 })).data
      .score === 0,
    "Votes aggregate across accounts",
  );
  check(
    (await visitor.call("post-vote", { id: ids.forum, value: 0 })).data
      .score === 1,
    "Vote can be removed",
  );
  check(
    (await guest.call("post-vote", { id: ids.forum, value: 1 })).status === 401,
    "Guests cannot vote",
  );
  check(
    (await owner.call("post-vote", { id: ids.forum, value: 99 })).status ===
      422,
    "Invalid vote value rejected",
  );
  check(
    (await owner.call("comment-vote", { id: rootReply, value: 1 })).data
      .score === 1,
    "Reply vote persists",
  );
  check(
    (await owner.call("comment-vote", { id: rootReply, value: 1 })).data
      .score === 1,
    "Reply vote is idempotent",
  );
  const childReply = await owner.call("comment", {
    id: ids.forum,
    parent_id: rootReply,
    body: "A nested response.",
  });
  check(childReply.status === 200, "Nested reply persists");
  const threaded = await guest.call("post-details", { id: ids.forum });
  check(
    threaded.data.comments.some(
      (c) => c.id === childReply.data.id && c.parent_id === rootReply,
    ),
    "Reply references its parent",
  );
  check(
    (
      await third.call("comment-edit", {
        id: rootReply,
        body: "Unauthorized change",
      })
    ).status === 403,
    "Reply edit is author only",
  );
  check(
    (
      await visitor.call("comment-edit", {
        id: rootReply,
        body: "An edited reply.",
      })
    ).status === 200,
    "Author can edit a reply",
  );
  check(
    (
      await owner.call("comment", {
        id: ids.market,
        parent_id: rootReply,
        body: "Wrong thread",
      })
    ).status === 422,
    "Cross-post reply target rejected",
  );
  let parent = childReply.data.id;
  for (let i = 0; i < 3; i++) {
    const nested = await owner.call("comment", {
      id: ids.forum,
      parent_id: parent,
      body: "Nested level " + i,
    });
    check(nested.status === 200, "Allowed nesting level " + i);
    parent = nested.data.id;
  }
  check(
    (
      await owner.call("comment", {
        id: ids.forum,
        parent_id: parent,
        body: "Too deep",
      })
    ).status === 422,
    "Reply nesting is bounded",
  );
  check(
    (await visitor.call("comment-delete", { id: rootReply })).status === 200,
    "Author can remove their reply",
  );
  const afterRemoval = await guest.call("post-details", { id: ids.forum });
  check(
    afterRemoval.data.comments.some(
      (c) => c.id === rootReply && c.body === "[Reply removed]",
    ) && afterRemoval.data.comments.some((c) => c.id === childReply.data.id),
    "Removal preserves the thread and hides removed content",
  );
  check(
    (await owner.call("comment-vote", { id: rootReply, value: 1 })).status ===
      404,
    "Removed reply cannot receive votes",
  );
  const top = await visitor.call("posts", { kind: "forum", sort: "top" });
  check(
    Number(top.data.posts[0].score) === 1,
    "Top-voted sort exposes aggregate score",
  );
  await visitor.call("save", { id: ids.market, enabled: true });
  await visitor.call("save", { id: ids.market, enabled: true });
  check(
    (await visitor.call("posts", { view: "saved" })).data.posts.length === 1,
    "Saving is persistent and idempotent",
  );
  check(
    (await owner.call("posts", { view: "saved" })).data.posts.length === 0,
    "Saved lists are private",
  );
  await visitor.call("rsvp", { id: ids.activities, enabled: true });
  await visitor.call("rsvp", { id: ids.activities, enabled: true });
  check(
    Number(
      (await guest.call("posts", { kind: "activities" })).data.posts[0]
        .attendees,
    ) === 1,
    "Activity RSVP is idempotent",
  );
  check(
    (await visitor.call("rsvp", { id: ids.market, enabled: true })).status ===
      422,
    "Only activities accept RSVPs",
  );
  check(
    (
      await visitor.call("request", {
        id: ids.rentals,
        message: "May I borrow this?",
        start_date: future(3),
        end_date: future(5),
      })
    ).status === 200,
    "Rental request persists",
  );
  check(
    (
      await visitor.call("request", {
        id: ids.rentals,
        message: "Again",
        start_date: future(3),
        end_date: future(5),
      })
    ).status === 409,
    "Duplicate rental request rejected",
  );
  const ownerRequests = await owner.call("requests", {});
  const request = ownerRequests.data.requests[0];
  check(ownerRequests.data.requests.length === 1, "Owner receives request");
  check(
    (await third.call("requests", {})).data.requests.length === 0,
    "Private requests are not visible to others",
  );
  check(
    (await third.call("request-reply", { id: request.id, state: "accepted" }))
      .status === 403,
    "Only listing owner can accept",
  );
  check(
    (await owner.call("request-reply", { id: request.id, state: "accepted" }))
      .status === 200,
    "Owner accepts rental request",
  );
  check(
    (
      await owner.call("request-message", {
        id: request.id,
        body: "Private test follow-up.",
      })
    ).status === 200,
    "Private follow-up message persists",
  );
  check(
    (await visitor.call("request-thread", { id: request.id })).data.messages
      .length === 1,
    "Requester can read the private conversation",
  );
  check(
    (await third.call("request-thread", { id: request.id })).status === 404,
    "Other users cannot read private conversations",
  );
  check(
    (
      await third.call("request", {
        id: ids.rentals,
        message: "Overlapping dates",
        start_date: future(4),
        end_date: future(6),
      })
    ).status === 409,
    "Overlapping accepted rental dates rejected",
  );
  await visitor.call("report", { id: ids.market, reason: "Test report" });
  check(
    (await visitor.call("reports", {})).status === 403,
    "Moderation is admin only",
  );
  check(
    (await owner.call("reports", {})).data.reports.length === 1,
    "Administrator sees reports",
  );
  check(
    (await owner.call("moderate", { id: ids.market })).status === 200,
    "Administrator can hide reported content",
  );
  check(
    (await guest.call("post-details", { id: ids.market })).status === 404,
    "Hidden post is not publicly readable",
  );
  check(
    (
      await owner.call("profile", {
        name: "Updated Name",
        university: "Test University",
        city: "Espoo",
      })
    ).data.user.name === "Updated Name",
    "Profile update persists",
  );
  const studies = await owner.call("study-data", {});
  check(
    studies.status === 200 &&
      studies.data.mode === "preview" &&
      !studies.data.connected,
    "Academic data is explicitly a disconnected preview",
  );
  check(
    studies.data.grades.length === 4 && studies.data.schedule.length > 0,
    "Academic preview includes schedule and grade examples",
  );
  check(
    (await guest.call("study-data", {})).status === 401,
    "Study overview requires a signed-in account",
  );
  const deletionPost = (await owner.call("post-create", {kind:"housing", title:"Deletion test room", body:"A temporary test listing", city:"Espoo", price_cents:0})).data.id;
  await visitor.call("save", {id:deletionPost, enabled:true});
  await visitor.call("request", {id:deletionPost, message:"Interested in this room"});
  const deletionRequest = (await visitor.call("requests", {})).data.requests.find(item => item.post_id === deletionPost);
  check((await guest.call("post-delete", {id:deletionPost})).status === 401, "Guests cannot delete posts");
  check((await visitor.call("post-delete", {id:deletionPost})).status === 403, "Another account cannot delete a post");
  check((await guest.call("post", {id:deletionPost})).status === 200, "Denied deletion leaves the post available");
  check((await owner.call("post-close", {id:deletionPost})).status === 200, "Owner can close a post before deletion");
  check((await owner.call("post-delete", {id:deletionPost})).status === 200, "Owner can delete their closed post");
  check((await guest.call("post", {id:deletionPost})).status === 404, "Deleted post cannot be opened publicly");
  check((await owner.call("post-details", {id:deletionPost})).status === 404, "Deleted post replies are unavailable even to owner");
  check(!(await owner.call("posts", {view:"mine"})).data.posts.some(item=>item.id===deletionPost), "Deleted post is removed from owner listings");
  check(!(await visitor.call("posts", {view:"saved"})).data.posts.some(item=>item.id===deletionPost), "Deleted post is removed from saved listings");
  const deletedRequests = (await visitor.call("requests", {})).data.requests.find(item=>item.id===deletionRequest.id);
  check(deletedRequests.state === "cancelled" && deletedRequests.title === "[Deleted post]", "Deletion cancels open requests and removes the original title");
  check(!(await visitor.call("request-thread", {id:deletionRequest.id})).data.open, "Existing private conversation becomes read-only");
  check((await visitor.call("request-message", {id:deletionRequest.id, body:"New message"})).status === 409, "Deleted posts cannot receive private request messages");
  check((await owner.call("post-delete", {id:deletionPost})).status === 200, "Repeating an owner deletion is safe");
  const activeDeletionPost = (await owner.call("post-create", {kind:"forum", title:"Remove active discussion", body:"Temporary discussion", city:"", price_cents:0})).data.id;
  check((await owner.call("post-delete", {id:activeDeletionPost})).status === 200, "Owner can delete an active forum post");
  check((await owner.call("post-delete", {id:"invalid"})).status === 422, "Deletion rejects malformed identifiers");
  check((await owner.call("chat", {message:"Help me understand this job listing. Advert excerpt: Full-time work with a regular daytime shift schedule."})).status === 503, "Job schedules use the general AI route instead of academic previews");
  check((await owner.call("chat", {message:"What should I check about the shift schedule?"})).status === 503, "Job schedule follow-ups do not become study previews");
  const photo=spawnSync(php,[...flags,...(process.env.UNIFY_TEST_NO_GD?["-d","extension=gd"]:[]),"-r","$im=imagecreatetruecolor(256,256); ob_start(); imagejpeg($im); echo base64_encode(ob_get_clean());"],{env,encoding:"utf8"});
  assert.equal(photo.status,0,photo.stderr);
  await testNetwork({owner,third,guest,check,photo:photo.stdout,prepareMail(recipient,mode){
    assert.match(recipient,/^[a-f0-9]{32}$/);
    const code=`require ${JSON.stringify(path.join(root,"server/lib.php").replaceAll("\\","/"))}; $db=unify_db(); $s=$db->prepare('DELETE FROM unify_connection_mail WHERE recipient_id=?'); $s->execute(['${recipient}']); ${mode==='cap'?`$s=$db->prepare('INSERT INTO unify_connection_mail(sender_id,recipient_id,attempted_at) VALUES(?,?,?)'); for($i=0;$i<5;$i++)$s->execute([bin2hex(random_bytes(16)),'${recipient}',time()]);`:''}`;
    const seeded=spawnSync(php,[...flags,"-r",code],{env,encoding:"utf8"});assert.equal(seeded.status,0,seeded.stderr);
  },async failMail(enabled){
    const value={...config,...(enabled?{mail_directory:path.join(local,"missing-mail-directory")}:{})};
    await writeFile(configFile,`<?php return json_decode(base64_decode('${Buffer.from(JSON.stringify(value)).toString("base64")}'),true);`);
  },async connectionMail(){
    const files=await readdir(path.join(local,"mail"));
    const messages=await Promise.all(files.map(file=>readFile(path.join(local,"mail",file),"utf8").then(JSON.parse)));
    return messages.filter(mail=>mail.subject==='You have a new connection request on Unify');
  }});
  await testSocial({owner,visitor,third,guest,check,seedMessages(thread,userId,count){
    const code = `require ${JSON.stringify(path.join(root,"server/lib.php").replaceAll("\\","/"))}; $db=unify_db(); $start=(int)$db->query("SELECT MAX(sequence_no) FROM unify_social_messages WHERE thread_id='${thread}'")->fetchColumn(); $s=$db->prepare('INSERT INTO unify_social_messages(id,thread_id,sequence_no,user_id,body,created_at) VALUES(?,?,?,?,?,?)'); for($i=1;$i<=${count};$i++)$s->execute([bin2hex(random_bytes(16)),'${thread}',$start+$i,'${userId}','Pagination fixture '.$i,time()]);`;
    const seeded=spawnSync(php,[...flags,"-r",code],{env,encoding:"utf8"});assert.equal(seeded.status,0,seeded.stderr);
  }});
  const gradeReply = await owner.call("chat", {
    message: "Show my grades",
    history: [],
  });
  check(
    gradeReply.status === 200 &&
      gradeReply.data.data_mode === "preview" &&
      gradeReply.data.reply.includes("No university account is connected"),
    "Study chat discloses preview and does not require the external AI provider",
  );
  const scheduleReply = await owner.call("chat", {
    message: "What is my next class?",
    history: [],
  });
  const savedChat = gradeReply.data.thread_id;
  check(/^[a-f0-9]{32}$/.test(savedChat) && gradeReply.data.saved, "Signed-in replies get a saved conversation");
  check((await owner.call("chat-list", {})).data.threads.some(t => t.id === savedChat), "Owner can list saved conversations");
  const searchedHistory=await owner.call("chat-list",{search:"Show my grades"});
  check(searchedHistory.status===200&&searchedHistory.data.threads.some(t=>t.id===savedChat)&&searchedHistory.data.threads.every(t=>t.title.includes("Show my grades")),"History search returns matching account-owned titles");
  check(!(await visitor.call("chat-list",{search:"Show my grades"})).data.threads.some(t=>t.id===savedChat),"History search cannot expose another account's conversation");
  check((await owner.call("chat-list",{search:"zzzzdoesnotexist"})).data.threads.length===0,"Unmatched history searches return an empty list");
  check((await owner.call("chat-list",{search:"%_"})).data.threads.length===0,"History search treats SQL wildcard characters literally");
  check((await owner.call("chat-list",{search:"x".repeat(121)})).status===422,"History search rejects excessive input");
  const restoredChat = await owner.call("chat-load", {thread_id: savedChat});
  check(restoredChat.data.messages.length === 2 && restoredChat.data.messages[1].text === gradeReply.data.reply && restoredChat.data.messages[1].sources[0].url === "/dashboard.html#studies", "Saved messages and source metadata are restored");
  check((await visitor.call("chat-load", {thread_id: savedChat})).status === 404, "Another account cannot read a conversation");
  check((await visitor.call("chat", {thread_id: savedChat, message: "Show my grades"})).status === 404, "Another account cannot append to a conversation");
  check((await guest.call("chat-list", {})).status === 401, "Guests cannot list history");
  check((await guest.call("chat-load", {thread_id: savedChat})).status === 401, "Guests cannot load history");
  check((await guest.call("chat", {thread_id: savedChat, message: "Show my grades"})).status === 401, "Guests cannot continue saved chats");
  check((await owner.call("chat-list", {offset: -1})).status === 422, "History pagination rejects invalid offsets");
  check((await owner.call("chat-load", {thread_id: "invalid"})).status === 422, "History rejects malformed conversation identifiers");
  check((await owner.call("chat", {thread_id: savedChat, message: "Find a study group"})).status === 503, "Provider failure is returned without saving a partial turn");
  check((await owner.call("chat-load", {thread_id: savedChat})).data.messages.length === 2, "Failed turn does not corrupt history");
  check((await owner.call("chat", {thread_id: savedChat, message: "Show my grades", history: "untrusted client context"})).status === 200, "Conversation lock releases after failure and server uses stored context");
  check((await owner.call("chat-load", {thread_id: savedChat})).data.messages.length === 4, "Existing conversation accepts the next complete turn");
  const returningOwner = new Client(); await returningOwner.call("session");
  await returningOwner.call("login", {email: "owner@example.test", password});
  check((await returningOwner.call("chat-load", {thread_id: savedChat})).data.messages.length === 4, "Owner can restore history in a separate signed-in session");
  const unicodeChat = await owner.call("chat", {message: "Show my grades 🌍 — kiitos"});
  check(unicodeChat.status === 200 && (await owner.call("chat-load", {thread_id: unicodeChat.data.thread_id})).data.messages[0].text === "Show my grades 🌍 — kiitos", "Saved conversations retain Unicode and emoji");
  check(
    scheduleReply.status === 200 &&
      scheduleReply.data.sources[0].url === "/dashboard.html#studies",
    "Study chat links to the academic overview",
  );
  check(
    (await guest.call("chat", { message: "Show my grades", history: [] }))
      .status === 401,
    "Academic chat cannot expose data to guests",
  );
  check(
    (await owner.call("google-start", {})).status === 503,
    "Unconfigured Google sign-in fails safely",
  );
  check(
    (await guest.call("google-callback")).status === 303,
    "Invalid OAuth callback redirects safely",
  );
  check(
    (await guest.call("chat", { message: "Find a study group", history: [] }))
      .status === 503,
    "Unconfigured AI fails safely",
  );
  await visitor.call("forgot", { email: "visitor@example.test" });
  const reset = await tokenFor("visitor@example.test", "reset");
  const resetClient = new Client();
  await resetClient.call("session");
  check(
    (
      await resetClient.call("reset", {
        token: reset,
        password: "A new test-only passphrase 987!",
      })
    ).status === 200,
    "Password recovery",
  );
  check(
    !(await visitor.call("session")).data.user,
    "Password reset revokes existing sessions",
  );
  check(
    (await resetClient.call("reset", { token: reset, password })).status ===
      422,
    "Reset token is single use",
  );
  check(
    (await visitor.call("login", { email: "visitor@example.test", password }))
      .status === 401,
    "Old password rejected",
  );
  check(
    (
      await visitor.call("login", {
        email: "visitor@example.test",
        password: "A new test-only passphrase 987!",
      })
    ).status === 200,
    "New password accepted",
  );
  await visitor.call("logout", {});
  check(!(await visitor.call("session")).data.user, "Logout clears identity");
  let throttled = false;
  for (let i = 0; i < 20; i++) {
    const attempt = await third.call("login", {
      email: "absent@example.test",
      password: "incorrect",
    });
    if (attempt.status === 429) {
      throttled = true;
      break;
    }
  }
  check(throttled, "Login attempts are rate limited across sessions");
  console.log(
    `Passed ${checks} account and community integration checks against a disposable SQLite database. No external email or AI calls were made.`,
  );
} finally {
  child.kill();
}
