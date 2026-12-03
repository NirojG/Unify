"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const node = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const request = async (action, body = {}) => {
    try { return await UnifyAccount.request(action, body); }
    catch (error) {
      if ([401,403].includes(error.status)) await checkAccount().catch(()=>{});
      throw error;
    }
  };
  const date = value => new Date(Number(value) * 1000).toLocaleString("en-GB", {timeZone:"Europe/Helsinki",dateStyle:"medium",timeStyle:"short"});
  let user = null, openListing, current = null, messages = [], inbox = [], listings = [], alerts = [];
  const drafts = new Map();
  let peer = null, reporting = "", loading = false, sending = false, version = 0, inboxMore = false, notificationMore = false;
  const messageStatus = text => { if ($("socialMessageStatus")) $("socialMessageStatus").textContent = text; };
  function button(text, work, className = "secondary-button") {
    const control = node("button", text, className); control.type = "button";
    control.onclick = async () => {
      if (control.disabled) return;
      control.disabled = true;
      try { await work(); } catch(error) { $("socialStatus").textContent = error.message; messageStatus(error.message); }
      finally { control.disabled = false; }
    };
    return control;
  }
  function gate(container) {
    container.replaceChildren(node("h2","Sign in to keep in touch."),node("p","Your conversations and notifications belong to your account."));
    const link=node("a","Sign in","account-link");link.href="/auth.html";container.append(link);
  }
  function renderInbox() {
    const list=$("inboxList");list.replaceChildren();
    if (!inbox.length) list.append(node("p","No conversations yet. Message a post author or open a joined activity's group chat.","form-hint"));
    for (const thread of inbox) {
      const item=button("",()=>openThread(thread.id),"inbox-item");
      item.setAttribute("aria-label","Open conversation: "+thread.title);
      item.setAttribute("aria-pressed",String(current?.id===thread.id));
      item.append(node("strong",thread.title),node("small",thread.kind==="activity"?"Activity group":thread.state==="accepted"?"Connected":thread.state==="pending"?"Message request":"Request declined"));
      if (Number(thread.unread)) item.append(node("span",Math.min(Number(thread.unread),99)+(Number(thread.unread)>99?"+":""),"social-count"));
      list.append(item);
    }
    $("moreInbox").hidden=!inboxMore;
    $("inboxListings").replaceChildren();
    if(!listings.length)$("inboxListings").append(node("p","Listing conversations will appear here.","form-hint"));
    for(const listing of listings) {
      const item=button("",()=>openListing(listing),"inbox-item");
      item.append(node("strong",listing.title),node("small",`${listing.owner_id===user.id?listing.requester:listing.owner} · ${listing.state}`));
      $("inboxListings").append(item);
    }
  }
  async function loadInbox(append=false) {
    if(!user)return;
    const data=await request("inbox",{offset:append?inbox.length:0});
    inbox=append?[...inbox,...data.threads]:data.threads;
    if(!append)listings=data.listings;
    inboxMore=data.has_more;renderInbox();
  }
  async function showInbox() {
    if(!user){gate($("socialSection"));return;}
    $("socialStatus").textContent="";
    try {await loadInbox();} catch(error){$("socialStatus").textContent=error.message;}
  }
  function renderMessages(forceBottom=false) {
    const list=$("socialMessageList");if(!list)return;
    const atBottom=list.scrollHeight-list.scrollTop-list.clientHeight<80;
    list.replaceChildren();
    for(const message of messages) {
      const item=node("article",undefined,"social-message"+(message.user_id===user.id?" mine":""));
      item.append(node("strong",message.user_id===user.id?"You":message.author),node("p",message.body),node("small",date(message.created_at)+" · Helsinki time"));
      if(message.user_id!==user.id&&!message.hidden) {
        const report=button("Report",()=>{
          reporting=message.id;$("messageReportReason").value="";$("messageReportStatus").textContent="";$("messageReportDialog").showModal();
        },"message-report-link");
        report.setAttribute("aria-label","Report message from "+message.author);item.append(report);
      }
      list.append(item);
    }
    if(!messages.length)list.append(node("p","Start the conversation.","form-hint"));
    if(atBottom||forceBottom)list.scrollTop=list.scrollHeight;
  }
  function updateConversation(thread) {
    current=thread;
    $("socialThreadTitle").textContent=thread.title;
    const notice=$("socialThreadNotice"),actions=$("socialThreadActions");actions.replaceChildren();
    if(thread.kind==="activity") notice.textContent=thread.can_send?"Visible to the host and everyone who has joined. Joining gives access to existing group messages.":"This activity is closed. Its chat is read-only.";
    else if(thread.blocked)notice.textContent="Messaging is blocked. Existing history remains in your account.";
    else if(thread.state==="pending")notice.textContent=thread.can_decide?"A new message request. Accept to continue, or decline.":"Your introduction was sent. You can chat after they accept.";
    else notice.textContent=thread.state==="accepted"?"Private conversation between you and this person.":"This message request was declined.";
    if(thread.can_decide) {
      for(const [label,decision]of [["Accept request","accepted"],["Decline","declined"]])actions.append(button(label,async()=>{
        await request("connection-decide",{id:thread.id,decision});await openThread(thread.id);await refreshNotifications();
      }));
    }
    if(thread.kind==="direct")actions.append(button(thread.blocked_by_me?"Unblock":"Block",async()=>{
      await request("block-user",{user_id:thread.peer_id,enabled:!thread.blocked_by_me});await openThread(thread.id);await refreshNotifications();
    },"social-text-button"));
    $("socialMessageForm").hidden=!thread.can_send;
    $("socialEarlier").hidden=!$("socialEarlier").dataset.more;
  }
  async function openThread(id) {
    if(!user){location.hash="inbox";return;}
    if(current&&$("socialMessageText"))drafts.set(current.id,$("socialMessageText").value);
    const ticket=++version; loading=true;
    try {
      if(location.hash!=="#inbox")location.hash="inbox";
      const data=await request("social-thread",{id});if(ticket!==version)return;
      messages=data.messages;
      const area=$("socialConversation");area.replaceChildren();
      document.body.classList.add("inbox-conversation-open");
      const back=button("Inbox",()=>{
        if(current&&$("socialMessageText"))drafts.set(current.id,$("socialMessageText").value);
        version++;current=null;messages=[];document.body.classList.remove("inbox-conversation-open");
        area.replaceChildren(node("h2","Choose a conversation."),node("p","Your in-page drafts are kept while you switch conversations.","form-hint"));renderInbox();
        $("refreshInbox").focus({preventScroll:true});$("socialSection").scrollIntoView({block:"start",behavior:"instant"});
      },"inbox-back");back.setAttribute("aria-label","Back to Inbox");area.append(back);
      const heading=node("div",undefined,"social-thread-heading");heading.append(node("h2",undefined));heading.firstChild.id="socialThreadTitle";
      const controls=node("div",undefined,"social-thread-actions");controls.id="socialThreadActions";heading.append(controls);area.append(heading);
      const notice=node("p",undefined,"social-thread-notice");notice.id="socialThreadNotice";area.append(notice);
      const earlier=button("Earlier messages",async()=>{
        const previous=await request("social-thread",{id,before:messages[0]?.sequence_no||0});
        if(current?.id!==id)return;
        const list=$("socialMessageList"),oldHeight=list.scrollHeight,oldTop=list.scrollTop;
        messages=[...previous.messages,...messages];renderMessages(false);list.scrollTop=oldTop+list.scrollHeight-oldHeight;
        earlier.dataset.more=previous.has_more?"yes":"";earlier.hidden=!previous.has_more;
      },"social-text-button");earlier.id="socialEarlier";earlier.dataset.more=data.has_more?"yes":"";area.append(earlier);
      const log=node("div",undefined,"social-message-list");log.id="socialMessageList";log.setAttribute("role","log");log.setAttribute("aria-label","Private and group messages");log.setAttribute("aria-live","polite");area.append(log);
      const state=node("p",undefined,"form-hint");state.id="socialMessageStatus";state.setAttribute("role","status");area.append(state);
      const form=node("form",undefined,"social-message-form");form.id="socialMessageForm";
      const label=node("label","Your message");label.htmlFor="socialMessageText";form.append(label);
      const textarea=node("textarea");textarea.id="socialMessageText";textarea.rows=2;textarea.maxLength=2000;textarea.required=true;textarea.placeholder="Write a message…";textarea.value=drafts.get(id)||"";form.append(textarea);
      const send=node("button","Send","account-link");send.type="submit";form.append(send);
      form.onsubmit=async event=>{
        event.preventDefault();if(sending||!textarea.value.trim())return;
        sending=true;send.disabled=true;const text=textarea.value;
        try {
          const result=await request("social-send",{id,message:text,after:messages.at(-1)?.sequence_no||0});
          if(current?.id!==id)return;
          const known=new Set(messages.map(m=>m.id));messages.push(...result.messages.filter(m=>!known.has(m.id)));
          if(textarea.value===text){textarea.value="";drafts.delete(id);}updateConversation(result.thread);renderMessages(true);messageStatus("");
          await loadInbox();
        }catch(error){messageStatus(error.message);}finally{sending=false;send.disabled=false;textarea.focus();}
      };
      area.append(form);updateConversation(data.thread);renderMessages(true);await loadInbox();await refreshNotifications();
      if (window.innerWidth < 1000) area.scrollIntoView({block:"start",behavior:"instant"});
    }catch(error){$("socialStatus").textContent=error.message;messageStatus(error.message);}
    finally{loading=false;}
  }
  function connect(person) {
    if(!user){location.assign("/auth.html");return;}
    peer=person;$("connectTitle").textContent="Message "+person.name;$("connectMessage").value="";$("connectStatus").textContent="";$("connectDialog").showModal();
  }
  async function openActivity(id) {
    if(!user){location.assign("/auth.html");return;}
    const data=await request("activity-chat",{id});await openThread(data.id);
  }
  $("connectForm").onsubmit=async event=>{
    event.preventDefault();const submit=event.submitter;submit.disabled=true;
    try {
      const data=await request("connection-start",{user_id:peer.id,message:$("connectMessage").value});
      $("connectDialog").close();await openThread(data.id);
      if(!data.created)messageStatus("You already have a conversation. Your new introduction was not sent again.");
    }catch(error){$("connectStatus").textContent=error.message;}finally{submit.disabled=false;}
  };
  $("peopleForm").onsubmit=async event=>{
    event.preventDefault();const submit=event.submitter;submit.disabled=true;$("peopleResults").replaceChildren();
    try {
      const data=await request("people",{search:$("peopleSearch").value.trim()});
      for(const person of data.people){const item=node("div",undefined,"person-result");item.append(node("strong",person.name),button("Message",()=>connect(person)));$("peopleResults").append(item);}
      if(!data.people.length)$("peopleResults").append(node("p","No public community contributors matched. You can also message someone from their post.","form-hint"));
    }catch(error){$("socialStatus").textContent=error.message;}finally{submit.disabled=false;}
  };
  async function loadBlocked() {
    const data=await request("blocked-users");$("blockedList").replaceChildren();
    if(!data.people.length)$("blockedList").append(node("p","No blocked accounts.","form-hint"));
    for(const person of data.people){const item=node("div",undefined,"person-result");item.append(node("strong",person.name),button("Unblock",async()=>{await request("block-user",{user_id:person.id,enabled:false});await loadBlocked();}));$("blockedList").append(item);}
  }
  $("openBlockedUsers").onclick=async()=>{
    $("blockedDialog").showModal();try{await loadBlocked();}catch(error){$("blockedList").textContent=error.message;}
  };
  $("messageReportForm").onsubmit=async event=>{
    event.preventDefault();event.submitter.disabled=true;
    try{await request("message-report",{message_id:reporting,reason:$("messageReportReason").value});$("messageReportDialog").close();messageStatus("Message reported to moderators.");}
    catch(error){$("messageReportStatus").textContent=error.message;}finally{event.submitter.disabled=false;}
  };
  async function followNotification(alert) {
    await request("notification-read",{id:alert.id});
    if(["connection","connection-update","message","group-message"].includes(alert.kind))await openThread(alert.target_id);
    else if(alert.kind==="listing-message") {
      await loadInbox();const listing=listings.find(item=>item.id===alert.target_id);
      if(listing){location.hash="inbox";await openListing(listing);}else location.hash="requests";
    }else if(["listing-request","listing-update"].includes(alert.kind))location.hash="requests";
    else location.hash="post="+alert.target_id;
    await refreshNotifications();
  }
  function renderNotifications() {
    $("notificationList").replaceChildren();
    if(!alerts.length)$("notificationList").append(node("p","You're all caught up. New replies, upvotes and messages will appear here.","form-hint"));
    for(const alert of alerts) {
      const item=button("",async()=>{try{await followNotification(alert);}catch(error){$("notificationStatus").textContent=error.message;}},"notification-item"+(Number(alert.read_at)?"":" unread"));
      item.append(node("strong",alert.title),node("span",alert.actor),node("small",date(alert.created_at)+" · Helsinki time"));
      if(!Number(alert.read_at))item.setAttribute("aria-label",alert.title+" from "+alert.actor+", unread");
      $("notificationList").append(item);
    }
    $("moreNotifications").hidden=!notificationMore;
  }
  async function refreshNotifications(append=false) {
    if(!user)return;
    const data=await request("notifications",{offset:append?alerts.length:0});
    alerts=append?[...alerts,...data.notifications]:data.notifications;notificationMore=data.has_more;
    for(const id of ["notificationBadge","navNotificationBadge"]){$(id).hidden=!data.unread;$(id).textContent=data.unread>99?"99+":String(data.unread);}
    if(!$("notificationsSection").hidden)renderNotifications();
  }
  async function showNotifications() {
    if(!user){gate($("notificationsSection"));return;}
    $("notificationStatus").textContent="";
    try{await refreshNotifications();}catch(error){$("notificationStatus").textContent=error.message;}
  }
  $("readAllNotifications").onclick=async()=>{
    try{await request("notification-read",{all:true});await refreshNotifications();}catch(error){$("notificationStatus").textContent=error.message;}
  };
  $("moreNotifications").onclick=()=>refreshNotifications(true).catch(error=>$("notificationStatus").textContent=error.message);
  $("moreInbox").onclick=()=>loadInbox(true).catch(error=>$("socialStatus").textContent=error.message);
  $("refreshInbox").onclick=()=>loadInbox().catch(error=>$("socialStatus").textContent=error.message);
  async function loadMessageReports() {
    if(!user?.is_admin)return;
    const data=await request("message-reports");const list=$("reportList");list.append(node("h2","Reported private messages"));
    if(!data.reports.length)list.append(node("p","No reported messages.","form-hint"));
    for(const report of data.reports) {
      const item=node("article",undefined,"request-card");item.append(node("strong","Reported message from "+report.author),node("p",report.body),node("p","Reason: "+report.reason),node("small","Reported by "+report.reporter));
      if(!Number(report.resolved_at))item.append(button("Mark reviewed",async()=>{await request("message-report-resolve",{id:report.id});item.replaceChildren(node("p","Report reviewed."));}));else item.append(node("p","Reviewed"));
      list.append(item);
    }
  }
  async function checkAccount() {
    const data=await UnifyAccount.session();
    if((data.user?.id||"")!==(user?.id||"")) {
      version++;current=null;messages=[];inbox=[];listings=[];alerts=[];drafts.clear();user=null;
      for(const id of ["socialConversation","inboxList","inboxListings","notificationList","peopleResults","blockedList"])$(id).replaceChildren();
      for(const id of ["connectDialog","blockedDialog","messageReportDialog"])if($(id).open)$(id).close();
      $("connectMessage").value="";$("messageReportReason").value="";
      document.body.classList.remove("inbox-conversation-open");location.reload();return false;
    }
    return true;
  }
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden&&user)checkAccount().catch(()=>{});
  });
  let ticks=0, polling=false;
  setInterval(async()=>{
    if(!user||document.hidden||polling)return;polling=true;
    try{
      if(++ticks%3===0){if(!await checkAccount())return;await refreshNotifications();if(!$("socialSection").hidden)await loadInbox();}
      if(current&&!$("socialSection").hidden&&!loading&&!sending){
        const id=current.id,ticket=version;
        const data=await request("social-thread",{id,after:messages.at(-1)?.sequence_no||0});
        if(current?.id!==id||ticket!==version)return;
        if(data.messages.length){const known=new Set(messages.map(m=>m.id));messages.push(...data.messages.filter(m=>!known.has(m.id)));renderMessages();}
        updateConversation(data.thread);messageStatus("");
      }
    }catch(error){if(current&&!$("socialSection").hidden){messageStatus(error.message);if($('socialMessageForm'))$('socialMessageForm').hidden=true;}}
    finally{polling=false;}
  },12000);
  window.UnifySocial={
    init(options){user=options.user;openListing=options.openListing;if(user)refreshNotifications().catch(()=>{});},
    showInbox,showNotifications,openThread,openActivity,connect,loadMessageReports,
  };
})();
