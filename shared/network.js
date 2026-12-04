"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const node=(tag,text,className)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;};
  const request=(action,body={})=>UnifyAccount.request(action,body);
  let user=null,view="discover",people=[],more=false,search="",version=0,peer=null,photoVersion=0,pendingPhoto="",confirmWork=null;
  if(new URLSearchParams(location.search).get("connections")==="received"){
    view="received";try{sessionStorage.setItem("unify-open-requests","yes");}catch{}
  }
  const say=text=>$("networkStatus").textContent=text;
  function button(label,work,className="secondary-button") {
    const el=node("button",label,className);el.type="button";
    el.onclick=async()=>{if(el.disabled)return;el.disabled=true;try{await work();}catch(error){say(error.message);}finally{el.disabled=false;}};return el;
  }
  function avatar(person,size="") {
    const el=node("span",undefined,"member-avatar"+(size?" "+size:""));el.setAttribute("aria-hidden","true");
    el.textContent=(person.name||person.title||"U").trim().split(/\s+/).slice(0,2).map(word=>[...word][0]||"").join("").toUpperCase();
    const value=Number(person.photo_version||(person.id===user?.id?photoVersion:0));
    if(value&&/^[a-f0-9]{32}$/.test(person.id||"")){
      const img=document.createElement("img");img.alt="";img.width=64;img.height=64;img.loading="lazy";img.decoding="async";
      img.src="/auth/index.php?action=avatar&user_id="+encodeURIComponent(person.id)+"&v="+value;img.onerror=()=>img.remove();el.append(img);
    }
    return el;
  }
  function count(received) {
    for(const id of ["connectionBadge","networkRequestCount"]){$(id).hidden=!received;$(id).textContent=received>99?"99+":String(received);}
  }
  async function action(name,id) {
    await request(name,{id});await load();await window.UnifySocial.refreshNotifications();
  }
  function confirm(title,description,label,work) {
    $("networkConfirmTitle").textContent=title;$("networkConfirmDescription").textContent=description;$("networkConfirmProceed").textContent=label;$("networkConfirmStatus").textContent="";confirmWork=work;$("networkConfirmDialog").showModal();
  }
  $("networkConfirmCancel").onclick=()=>$("networkConfirmDialog").close();
  $("networkConfirmProceed").onclick=async()=>{
    if(!confirmWork||$("networkConfirmProceed").disabled)return;
    $("networkConfirmProceed").disabled=true;$("networkConfirmCancel").disabled=true;
    try{await confirmWork();$("networkConfirmDialog").close();confirmWork=null;}catch(error){$("networkConfirmStatus").textContent=error.message;}finally{$("networkConfirmProceed").disabled=false;$("networkConfirmCancel").disabled=false;}
  };
  $("networkConfirmDialog").addEventListener("cancel",event=>{if($("networkConfirmProceed").disabled)event.preventDefault();});
  function render() {
    $("networkPeople").replaceChildren();
    const empty={discover:["No people match yet.","Try another name, university or city. University and city only match when a member shares them."],accepted:["Your connections start here.","Find someone and send a connection request. Once accepted, you can chat privately."],received:["No pending requests.","Connection requests you receive will appear here."],sent:["No requests waiting.","Requests you've sent appear here until they are accepted, declined or withdrawn."]};
    if(!people.length){const el=node("div",undefined,"network-empty");el.append(node("h2",empty[view][0]),node("p",empty[view][1]));$("networkPeople").append(el);}
    for(const person of people){
      const card=node("article",undefined,"member-card");card.dataset.personId=person.id;
      const info=node("div",undefined,"member-card-heading");info.append(avatar(person,"large"));const heading=node("div");heading.append(node("h2",person.name));
      heading.append(node("p",[person.university,person.city].filter(Boolean).join(" · ")||"Unify member","member-meta"));info.append(heading);card.append(info);
      const relation=person.connection,actions=node("div",undefined,"member-actions");
      if(relation.state==="accepted"){
        card.append(node("span","Connected","connection-state accepted"));
        actions.append(button("Message",()=>window.UnifySocial.openThread(relation.id),"account-link"));
        actions.append(button("Remove",()=>confirm("Remove connection?",`You and ${person.name} will need to connect again before sending more messages. Existing chat history is kept.`,"Remove connection",()=>action("connection-remove",relation.id)),"social-text-button"));
      }else if(relation.state==="pending"&&relation.direction==="received"){
        card.append(node("span","Wants to connect","connection-state"));
        if(relation.note)card.append(node("p",relation.note,"connection-note"));
        actions.append(button("Accept",async()=>{await request("connection-decide",{id:relation.id,decision:"accepted"});await load();say("Connected. You can now message each other.");await window.UnifySocial.refreshNotifications();},"account-link"));
        actions.append(button("Decline",async()=>{await request("connection-decide",{id:relation.id,decision:"declined"});await load();say("Connection request declined.");await window.UnifySocial.refreshNotifications();}));
      }else if(relation.state==="pending"){
        card.append(node("span","Request sent","connection-state"));actions.append(button("Withdraw request",async()=>{await action("connection-cancel",relation.id);say("Connection request withdrawn.");}));
      }else if(relation.can_connect)actions.append(button("Connect",()=>connect(person),"account-link"));
      else card.append(node("p","Request unavailable for now.","form-hint"));
      card.append(actions);$("networkPeople").append(card);
    }
    $("networkMore").hidden=!more;
    document.querySelectorAll("[data-network-view]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.networkView===view)));
  }
  async function load(append=false) {
    if(!user)return;const ticket=++version;
    $("networkPeople").setAttribute("aria-busy","true");
    try{
      const data=await request(view==="discover"?"people":"connections",{view,search,offset:append?people.length:0});if(ticket!==version)return;
      people=append?[...people,...data.people.filter(person=>!people.some(old=>old.id===person.id))]:data.people;more=data.has_more;count(data.received);render();
    }finally{if(ticket===version)$("networkPeople").setAttribute("aria-busy","false");}
  }
  async function show(nextView) {
    if(!user){const link=node("a","Sign in","account-link");link.href="/auth.html";$("networkPeople").replaceChildren(node("p","Sign in to find people and connect."),link);return;}
    if(nextView)view=nextView;say("");try{await load();}catch(error){say(error.message);}
  }
  async function go(nextView="discover") {
    view=nextView;search="";$("networkSearch").value="";
    if(location.hash!=="#connections")location.hash="connections";
    else await show();
  }
  async function connect(person) {
    if(!user){location.assign("/auth.html");return;}
    const data=await request("connection-status",{user_id:person.id});
    if(data.connection.can_message){await window.UnifySocial.openThread(data.connection.id);return;}
    if(data.connection.state==="pending"){await go(data.connection.direction==="received"?"received":"sent");return;}
    if(!data.connection.can_connect){say("This connection request is unavailable for now.");return;}
    peer=data.person;$("connectTitle").textContent="Connect with "+peer.name;$("connectMessage").value="";$("connectStatus").textContent="";$("connectDialog").showModal();
  }
  $("connectForm").onsubmit=async event=>{
    event.preventDefault();const submit=event.submitter;submit.disabled=true;
    try{await request("connection-start",{user_id:peer.id,message:$("connectMessage").value});$("connectDialog").close();await go("sent");say("Connection request sent. Messaging becomes available after acceptance.");}
    catch(error){$("connectStatus").textContent=error.message;}finally{submit.disabled=false;}
  };
  document.querySelectorAll("[data-network-view]").forEach(el=>el.onclick=async()=>{view=el.dataset.networkView;await show();});
  $("networkSearchForm").onsubmit=event=>{event.preventDefault();search=$("networkSearch").value.trim();show();};
  let searchTimer;$("networkSearch").oninput=()=>{clearTimeout(searchTimer);const value=$("networkSearch").value.trim();if(value&&[...value].length<2)return;searchTimer=setTimeout(()=>{search=value;show();},350);};
  $("networkMore").onclick=()=>load(true).catch(error=>say(error.message));
  $("networkBlocked").onclick=()=>window.UnifySocial.openBlocked();
  async function loadProfile() {
    if(!user)return;
    pendingPhoto="";$("saveProfilePhoto").hidden=true;$("profilePhotoInput").value="";
    try{
      const data=await request("network-settings");photoVersion=data.photo_version;
      $("profilePhotoPreview").replaceChildren(avatar(user,"profile"));$("removeProfilePhoto").hidden=!photoVersion;
      $("profilePhotoInput").disabled=!data.photo_supported;
      $("profilePhotoStatus").textContent=data.photo_supported?"":"Photo processing is unavailable on this server.";
      $("networkDiscoverable").checked=data.settings.discoverable;$("networkShowUniversity").checked=data.settings.show_university;$("networkShowCity").checked=data.settings.show_city;
      $("networkEmailRequests").checked=data.settings.email_requests;
    }catch(error){$("profilePhotoStatus").textContent=error.message;}
  }
  $("networkPrivacyForm").onsubmit=async event=>{
    event.preventDefault();event.submitter.disabled=true;
    try{await request("network-settings",{settings:{discoverable:$("networkDiscoverable").checked,show_university:$("networkShowUniversity").checked,show_city:$("networkShowCity").checked,email_requests:$("networkEmailRequests").checked}});$("networkPrivacyStatus").textContent="Privacy and email settings saved.";}
    catch(error){$("networkPrivacyStatus").textContent=error.message;}finally{event.submitter.disabled=false;}
  };
  $("profilePhotoInput").onchange=async()=>{
    const file=$("profilePhotoInput").files[0];pendingPhoto="";$("saveProfilePhoto").hidden=true;if(!file)return;
    try{
      if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>6*1024*1024)throw Error("Choose a JPEG, PNG or WebP under 6 MB.");
      const bitmap=await createImageBitmap(file,{resizeWidth:512});
      const canvas=document.createElement("canvas");canvas.width=256;canvas.height=256;const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,256,256);const side=Math.min(bitmap.width,bitmap.height);ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,256,256);bitmap.close();
      let encoded=canvas.toDataURL("image/jpeg",.82);if(encoded.length>58000)encoded=canvas.toDataURL("image/jpeg",.6);
      if(encoded.length>60000)throw Error("Try a simpler or smaller photo.");pendingPhoto=encoded.split(",")[1];
      const img=document.createElement("img");img.src=encoded;img.alt="Your selected photo preview";img.className="selected-profile-photo";$("profilePhotoPreview").replaceChildren(img);$("saveProfilePhoto").hidden=false;$("profilePhotoStatus").textContent="Preview ready. Save to use this photo on Unify.";
    }catch(error){$("profilePhotoStatus").textContent=error.message;}
  };
  $("saveProfilePhoto").onclick=async()=>{
    if(!pendingPhoto)return;$("saveProfilePhoto").disabled=true;
    try{const data=await request("profile-photo-upload",{image:pendingPhoto});photoVersion=data.photo_version;pendingPhoto="";$("saveProfilePhoto").hidden=true;$("profilePhotoInput").value="";await loadProfile();$("profilePhotoStatus").textContent="Profile photo saved.";}
    catch(error){$("profilePhotoStatus").textContent=error.message;}finally{$("saveProfilePhoto").disabled=false;}
  };
  $("removeProfilePhoto").onclick=()=>confirm("Remove profile photo?","Your initials will be shown instead. You can upload another photo later.","Remove photo",async()=>{await request("profile-photo-delete");photoVersion=0;pendingPhoto="";$("saveProfilePhoto").hidden=true;await loadProfile();$("profilePhotoStatus").textContent="Profile photo removed.";});
  window.UnifyNetwork={init(value){user=value;
    try{if(user&&sessionStorage.getItem("unify-open-requests")==="yes"){
      sessionStorage.removeItem("unify-open-requests");view="received";
      const url=new URL(location.href);url.searchParams.delete("connections");url.hash="connections";history.replaceState(null,"",url);
    }}catch{}
  },show,go,connect,avatar,count,loadProfile,reset(){version++;user=null;people=[];peer=null;photoVersion=0;pendingPhoto="";$("networkPeople").replaceChildren();$("profilePhotoPreview").replaceChildren();}};
})();
