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
  const sendKeys = new Map();
  let inboxView="personal",inboxQuery="",inboxVersion=0,notificationFilter="all",notificationVersion=0;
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
    const selected=inboxView==="listing"?listings:inbox;
    if(!selected.length){
      const hint=node("div",undefined,"inbox-empty");
      hint.append(node("p",inboxQuery?"No conversations match your search.":inboxView==="personal"?"No personal chats yet. Accepted connections can message each other here.":inboxView==="activity"?"No activity chats yet. Open a group from an activity you've joined.":"No listing conversations yet."));
      const link=node("a",inboxView==="activity"?"Explore activities":inboxView==="listing"?"Manage listing requests":"Find connections","social-text-link");link.href=inboxView==="activity"?"#activities":inboxView==="listing"?"#requests":"#connections";hint.append(link);list.append(hint);
    }
    for(const thread of selected){
      const listing=inboxView==="listing";
      const item=button("",()=>listing?openListing(thread):openThread(thread.id),"inbox-item");
      item.setAttribute("aria-label","Open conversation: "+thread.title);item.setAttribute("aria-pressed",String(!listing&&current?.id===thread.id));
      const name=listing?(thread.owner_id===user.id?thread.requester:thread.owner):thread.title;
      const id=listing?(thread.owner_id===user.id?thread.user_id:thread.owner_id):thread.kind==="direct"?thread.peer_id:"";
      item.append(UnifyNetwork.avatar({id,name,photo_version:thread.photo_version}));
      const copy=node("div",undefined,"inbox-item-copy");copy.append(node("strong",thread.title),node("small",listing?name+" · "+thread.state:thread.kind==="activity"?"Activity group":thread.state==="removed"?"Disconnected · read-only":"Personal chat"));
      copy.append(node("span",listing?thread.message:thread.last_message||"Start the conversation.","inbox-preview"));item.append(copy);
      if(Number(thread.unread))item.append(node("span",Number(thread.unread)>99?"99+":String(thread.unread),"social-count"));list.append(item);
    }
    $("moreInbox").hidden=!inboxMore;
    document.querySelectorAll("[data-inbox-view]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.inboxView===inboxView)));
  }
  async function loadInbox(append=false) {
    if(!user)return;const ticket=++inboxVersion,selectedView=inboxView;
    const data=await request("inbox",{kind:inboxView==="personal"?"direct":inboxView,search:inboxQuery,offset:append?(inboxView==="listing"?listings.length:inbox.length):0});
    if(ticket!==inboxVersion||selectedView!==inboxView)return;
    inbox=append?[...inbox,...data.threads.filter(item=>!inbox.some(old=>old.id===item.id))]:data.threads;
    listings=append?[...listings,...data.listings.filter(item=>!listings.some(old=>old.id===item.id))]:data.listings;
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
      const author=node("div",undefined,"social-message-author");author.append(UnifyNetwork.avatar({id:message.user_id,name:message.author,photo_version:message.photo_version}),node("strong",message.user_id===user.id?"You":message.author));
      item.append(author,node("p",message.body),node("small",date(message.created_at)+" · Helsinki time"));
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
    else if(thread.state==="pending")notice.textContent="Connection request pending. Manage it in Connections before chatting.";
    else notice.textContent=thread.state==="accepted"?"Private chat with your connection.":"You are not connected. Connect again before sending more messages.";
    if(thread.kind==="direct"&&thread.state!=="accepted")actions.append(button("View connections",()=>UnifyNetwork.go(thread.can_decide?"received":"discover"),"social-text-button"));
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
      messages=data.messages;inboxView=data.thread.kind==="activity"?"activity":"personal";inboxQuery="";$("inboxSearch").value="";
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
          let key=sendKeys.get(id);if(!key||key.text!==text){key={text,id:crypto.randomUUID().replaceAll("-","")};sendKeys.set(id,key);}
          const result=await request("social-send",{id,message:text,request_id:key.id,after:messages.at(-1)?.sequence_no||0});
          if(current?.id!==id)return;
          const known=new Set(messages.map(m=>m.id));messages.push(...result.messages.filter(m=>!known.has(m.id)));
          if(textarea.value===text){textarea.value="";drafts.delete(id);}sendKeys.delete(id);updateConversation(result.thread);renderMessages(true);messageStatus("");
          await loadInbox();
        }catch(error){messageStatus(error.message);}finally{sending=false;send.disabled=false;textarea.focus();}
      };
      area.append(form);updateConversation(data.thread);renderMessages(true);await loadInbox();await refreshNotifications();
      if (window.innerWidth < 1000) area.scrollIntoView({block:"start",behavior:"instant"});
    }catch(error){$("socialStatus").textContent=error.message;messageStatus(error.message);}
    finally{loading=false;}
  }
  function connect(person) { return UnifyNetwork.connect(person); }
  async function openActivity(id) {
    if(!user){location.assign("/auth.html");return;}
    const data=await request("activity-chat",{id});await openThread(data.id);
  }
  async function loadBlocked() {
    const data=await request("blocked-users");$("blockedList").replaceChildren();
    if(!data.people.length)$("blockedList").append(node("p","No blocked accounts.","form-hint"));
    for(const person of data.people){const item=node("div",undefined,"person-result");item.append(node("strong",person.name),button("Unblock",async()=>{await request("block-user",{user_id:person.id,enabled:false});await loadBlocked();}));$("blockedList").append(item);}
  }
  async function openBlocked(){
    $("blockedDialog").showModal();try{await loadBlocked();}catch(error){$("blockedList").textContent=error.message;}
  };
  $("openBlockedUsers").onclick=openBlocked;
  $("messageReportForm").onsubmit=async event=>{
    event.preventDefault();event.submitter.disabled=true;
    try{await request("message-report",{message_id:reporting,reason:$("messageReportReason").value});$("messageReportDialog").close();messageStatus("Message reported to moderators.");}
    catch(error){$("messageReportStatus").textContent=error.message;}finally{event.submitter.disabled=false;}
  };
  async function followNotification(alert) {
    await request("notification-read",{id:alert.id,revision:Number(alert.revision)});
    if(["connection","connection-update"].includes(alert.kind))await UnifyNetwork.go(alert.kind==="connection"?"received":"accepted");
    else if(["message","group-message"].includes(alert.kind))await openThread(alert.target_id);
    else if(alert.kind==="listing-message") {
      await loadInbox();const listing=listings.find(item=>item.id===alert.target_id);
      if(listing){location.hash="inbox";await openListing(listing);}else location.hash="requests";
    }else if(["listing-request","listing-update"].includes(alert.kind))location.hash="requests";
    else location.hash="post="+alert.target_id;
    await refreshNotifications();
  }
  function renderNotifications() {
    $("notificationList").replaceChildren();
    if(!alerts.length)$("notificationList").append(node("p",notificationFilter==="unread"?"No unread notifications.":"No updates in this view yet.","form-hint"));
    for(const alert of alerts){
      const card=node("article",undefined,"notification-card"+(Number(alert.read_at)?"":" unread"));card.append(UnifyNetwork.avatar({id:alert.actor_id,name:alert.actor,photo_version:alert.photo_version}));
      const open=button("",async()=>{try{await followNotification(alert);}catch(error){$("notificationStatus").textContent=error.message;}},"notification-open");
      open.append(node("strong",alert.title),node("span",alert.actor),node("small",date(alert.created_at)+" · Helsinki time"));
      open.setAttribute("aria-label",alert.title+" from "+alert.actor+(Number(alert.read_at)?"":", unread"));card.append(open);
      if(!Number(alert.read_at)){const read=button("✓",async()=>{await request("notification-read",{id:alert.id,revision:Number(alert.revision)});await refreshNotifications();},"notification-read");read.setAttribute("aria-label","Mark notification from "+alert.actor+" as read");card.append(read);}
      $("notificationList").append(card);
    }
    $("moreNotifications").hidden=!notificationMore;
    document.querySelectorAll("[data-notification-filter]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.notificationFilter===notificationFilter)));
  }
  async function refreshNotifications(append=false) {
    if(!user)return;const ticket=++notificationVersion,filter=notificationFilter;
    const data=await request("notifications",{filter,offset:append?alerts.length:0});if(ticket!==notificationVersion||filter!==notificationFilter)return;
    alerts=append?[...alerts,...data.notifications.filter(item=>!alerts.some(old=>old.id===item.id))]:data.notifications;notificationMore=data.has_more;
    for(const id of ["notificationBadge","navNotificationBadge"]){$(id).hidden=!data.unread;$(id).textContent=data.unread>99?"99+":String(data.unread);}
    UnifyNetwork.count(data.incoming_connections||0);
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
  document.querySelectorAll("[data-inbox-view]").forEach(el=>el.onclick=async()=>{inboxView=el.dataset.inboxView;inboxVersion++;try{await loadInbox();}catch(error){$("socialStatus").textContent=error.message;}});
  let inboxSearchTimer;$("inboxSearch").oninput=()=>{clearTimeout(inboxSearchTimer);inboxQuery=$("inboxSearch").value.trim();inboxVersion++;inboxSearchTimer=setTimeout(()=>loadInbox().catch(error=>$("socialStatus").textContent=error.message),300);};
  document.querySelectorAll("[data-notification-filter]").forEach(el=>el.onclick=async()=>{notificationFilter=el.dataset.notificationFilter;notificationVersion++;try{await refreshNotifications();}catch(error){$("notificationStatus").textContent=error.message;}});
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
      version++;current=null;messages=[];inbox=[];listings=[];alerts=[];drafts.clear();sendKeys.clear();UnifyNetwork.reset();user=null;
      for(const id of ["socialConversation","inboxList","inboxListings","notificationList","blockedList"])$(id).replaceChildren();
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
      if(++ticks%4===0){if(!await checkAccount())return;await refreshNotifications();if(!$("socialSection").hidden)await loadInbox();}
      if(current&&!$("socialSection").hidden&&!loading&&!sending){
        const id=current.id,ticket=version;
        const data=await request("social-thread",{id,after:messages.at(-1)?.sequence_no||0});
        if(current?.id!==id||ticket!==version)return;
        if(data.messages.length){const known=new Set(messages.map(m=>m.id));messages.push(...data.messages.filter(m=>!known.has(m.id)));renderMessages();}
        updateConversation(data.thread);messageStatus("");
      }
    }catch(error){if(current&&!$("socialSection").hidden){messageStatus(error.message);if($('socialMessageForm'))$('socialMessageForm').hidden=true;}}
    finally{polling=false;}
  },3000);
  window.UnifySocial={
    init(options){user=options.user;openListing=options.openListing;if(user)refreshNotifications().catch(()=>{});},
    showInbox,showNotifications,openThread,openActivity,connect,loadMessageReports,openBlocked,refreshNotifications,
  };
})();
