'use strict';
const $=id=>document.getElementById(id);
const services={
 jobs:{name:'Jobs & gigs',icon:'⌕',description:'Discover English-friendly opportunities and work shared by your community.',cta:'Find your next opportunity'},
 ai:{name:'UnifyAI',icon:'✦',description:'A little guidance for work, study, and everyday life in Finland.',cta:'Start a conversation'},
 housing:{name:'Housing Help',icon:'⌂',description:'Share available rooms, look for a place, and ask about settling in.',cta:'Explore housing'},
 forum:{name:'Student Forums',icon:'☏',description:'Ask a question, share an experience, or help someone find their feet.',cta:'Join the conversation'},
 market:{name:'Buy & Sell',icon:'▧',description:'Give student essentials a second chapter, from books to furniture.',cta:'Browse the marketplace'},
 activities:{name:'Clubs & Activities',icon:'☀',description:'Find your people through sports, hobbies, and student meetups.',cta:'Find an activity'},
 freecycle:{name:'Freecycle',icon:'♧',description:'Useful to someone new. Give away items or find something you need.',cta:'Explore free items'},
 rentals:{name:'Student Rentals',icon:'◷',description:'Borrow for the moment. Request equipment for the days you need it.',cta:'Browse rentals'},
 health:{name:'Health & essentials',icon:'♡',description:'Find official starting points for healthcare, transport, and life in Finland.',cta:'Find practical support'},
 gigs:{name:'Community gigs',icon:'⌕',description:'Share short-term work opportunities. Check terms directly with the author.',cta:'Browse gigs'}
};
let user=null,route='home',posts=[],offset=0,loadVersion=0,activePost=null,editingId=null,ready=false;
const kindRoutes=['housing','forum','market','activities','freecycle','rentals','gigs'];
function node(tag,text,className){const element=document.createElement(tag);if(text!==undefined)element.textContent=String(text);if(className)element.className=className;return element;}
function button(text,handler,className='secondary-button'){const element=node('button',text,className);element.type='button';element.onclick=()=>run(element,handler);return element;}
function link(text,href,className){const element=node('a',text,className);element.href=href;return element;}
function status(text,error=false){$('dashStatus').textContent=text;$('dashStatus').className='dash-status'+(error?' error':'');}
async function run(control,handler){if(control.disabled)return;control.disabled=true;try{await handler();}catch(error){if($('detailDialog').open)$('detailStatus').textContent=error.message;else status(error.message,true);}finally{control.disabled=false;}}
function needUser(){if(user)return true;status('Sign in to post, save, join activities, or send a request.');location.hash='profile';return false;}
function dateLabel(value){return new Date(typeof value==='number'?value*1000:value).toLocaleString('en-GB',{timeZone:'Europe/Helsinki',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});}
function priceLabel(post){if(post.kind==='freecycle')return 'Free to a new home';if(['forum','activities'].includes(post.kind))return '';return new Intl.NumberFormat('en-FI',{style:'currency',currency:'EUR'}).format(Number(post.price_cents)/100)+(post.kind==='rentals'?' / day':'');}
function empty(title,description,target=$('postGrid')){const box=node('div',undefined,'empty-state');box.append(node('span','✦'),node('h2',title),node('p',description));target.replaceChildren(box);}
for(const key of Object.keys(services).filter(key=>key!=='gigs')){const service=services[key];const card=link('',`#${key}`,'ecosystem-card');card.append(node('span',service.icon,'service-icon'),node('h3',service.name),node('p',service.description),node('span',service.cta,'service-cta'));$('ecosystemGrid').append(card);}
function updateAccount(){
 $('accountName').textContent=user?`Moi, ${user.name.split(' ')[0]}`:'';$('accountButton').textContent=user?'My account':'Sign in';$('accountButton').href=user?'#profile':'/auth.html';$('moderationNav').hidden=!user?.is_admin;
 if(user){$('greeting').replaceChildren(node('span',`Moi, ${user.name.split(' ')[0]}.`),document.createElement('br'),document.createTextNode('Make yourself at home.'));}
}
async function loadPosts(append=false){
 const version=++loadVersion;$('loadMore').disabled=true;
 if(!append){posts=[];offset=0;empty('Finding your community…','Loading posts from Unify.');}
 try{
  const data=await UnifyAccount.request('posts',{kind:kindRoutes.includes(route)?route:'',view:['saved','mine'].includes(route)?route:'',search:$('postSearch').value,city:$('citySearch').value,offset});
  if(version!==loadVersion)return;posts=append?[...posts,...data.posts]:data.posts;offset=posts.length;renderPosts();$('loadMore').hidden=!data.has_more;
 }catch(error){if(version!==loadVersion)return;empty('Couldn’t load your community.',error.message);$('loadMore').hidden=true;}
 finally{if(version===loadVersion)$('loadMore').disabled=false;}
}
function renderPosts(){
 $('postGrid').replaceChildren();if(!posts.length){empty(route==='saved'?'Keep good things close.':'Be the first to start something.',route==='saved'?'Save a post to find it here later.':'There are no posts in this view yet. Try another search or share something useful.');return;}
 for(const post of posts){
  const card=node('article',undefined,'post-card');const meta=node('div',undefined,'post-meta');meta.append(node('span',services[post.kind]?.name||post.kind,'post-kind'),node('span',post.city||'Location not specified'));if(post.state!=='active')meta.append(node('span',post.state,'post-state'));
  const title=node('h2');title.append(button(post.title,()=>showPost(post),''));card.append(meta,title,node('p',post.body.length>180?post.body.slice(0,180)+'…':post.body,'post-summary'));
  const price=priceLabel(post);if(price)card.append(node('p',price,'post-price'));if(post.event_at)card.append(node('p',post.event_at.replace('T',' · ')+' · Helsinki time','post-summary'));
  const footer=node('div',undefined,'post-card-footer');footer.append(node('small',`${post.author} · ${Number(post.replies)} replies${post.kind==='activities'?' · '+Number(post.attendees)+' joining':''}`));
  const actions=node('div',undefined,'detail-actions');actions.append(button('View post',()=>showPost(post)));
  if(post.state==='active'){const save=button(Number(post.saved)?'♥':'♡',async()=>{if(!needUser())return;await UnifyAccount.request('save',{id:post.id,enabled:!Number(post.saved)});await loadPosts();},'save-post');save.setAttribute('aria-label',(Number(post.saved)?'Unsave ':'Save ')+post.title);save.setAttribute('aria-pressed',String(Boolean(Number(post.saved))));actions.append(save);}
  footer.append(actions);card.append(footer);$('postGrid').append(card);
 }
}
function openEditor(post=null){if(!needUser())return;editingId=post?.id||null;$('postForm').reset();$('postFormStatus').textContent='';$('postDialogTitle').textContent=post?'Edit your post':'Share with your community';$('publishPost').textContent=post?'Save changes':'Publish post';$('postKind').value=post?.kind||(kindRoutes.includes(route)?route:'forum');$('postKind').disabled=Boolean(post);$('postTitle').value=post?.title||'';$('postBody').value=post?.body||'';$('postCity').value=post?.city||user.city||'';$('postPrice').value=post?Number(post.price_cents)/100:0;$('postEvent').value=post?.event_at||'';updatePostFields();$('postDialog').showModal();}
function updatePostFields(){const kind=$('postKind').value;$('priceField').hidden=['forum','activities','freecycle'].includes(kind);$('eventField').hidden=kind!=='activities';$('postEvent').required=kind==='activities';$('priceUnit').textContent=kind==='rentals'?'per day':'';}
$('postKind').onchange=updatePostFields;$('createPost').onclick=()=>openEditor();
$('postForm').onsubmit=async event=>{event.preventDefault();const submit=$('publishPost');submit.disabled=true;$('postFormStatus').textContent='';try{await UnifyAccount.request(editingId?'post-edit':'post-create',{...(editingId?{id:editingId}:{}),kind:$('postKind').value,title:$('postTitle').value,body:$('postBody').value,city:$('postCity').value,price_cents:Math.round(Number($('postPrice').value)*100),event_at:$('postEvent').value});$('postDialog').close();status(editingId?'Your post has been updated.':'Your post is now in the community.');if(!kindRoutes.includes(route)&&!['saved','mine'].includes(route))location.hash=$('postKind').value;else await loadPosts();}catch(error){$('postFormStatus').textContent=error.message;}finally{submit.disabled=false;}};
async function showPost(post){
 activePost=post;$('detailStatus').textContent='';$('detailTitle').textContent=post.title;$('detailContent').replaceChildren(node('p',`${post.author} · ${post.city||'Location not specified'}`,'detail-byline'),node('p',post.body,'post-full-body'));
 const price=priceLabel(post);if(price)$('detailContent').append(node('p',price,'post-price'));if(post.event_at)$('detailContent').append(node('p',post.event_at.replace('T',' · ')+' · Helsinki time'));
 $('detailActions').replaceChildren();$('requestFormSection').hidden=true;$('commentForm').hidden=!user||post.state!=='active';$('commentText').value='';$('requestMessage').value='';$('rentalStart').value='';$('rentalEnd').value='';
 if(post.state==='active'){
  if(user?.id===post.owner_id){$('detailActions').append(button('Edit post',()=>{$('detailDialog').close();openEditor(post);}),button('Close post',async()=>{await UnifyAccount.request('post-close',{id:post.id});$('detailDialog').close();status('Your post is closed and no longer appears in public results.');await loadPosts();}));}
  else{
   if(post.kind==='activities')$('detailActions').append(button(Number(post.joined)?'Leave activity':'Join activity',async()=>{if(!needUser()){ $('detailDialog').close();return;}await UnifyAccount.request('rsvp',{id:post.id,enabled:!Number(post.joined)});post.joined=Number(post.joined)?0:1;$('detailDialog').close();status(post.joined?'You joined this activity.':'You left this activity.');await loadPosts();}));
   if(['housing','market','freecycle','rentals','gigs'].includes(post.kind))$('detailActions').append(button(post.kind==='rentals'?'Request rental dates':'Contact the author',()=>{if(!needUser()){ $('detailDialog').close();return;}$('requestFormSection').hidden=false;$('rentalDates').hidden=post.kind!=='rentals';$('rentalStart').required=post.kind==='rentals';$('rentalEnd').required=post.kind==='rentals';$('requestMessage').focus();}));
   if(user)$('detailActions').append(button('Report post',()=>{$('reportReason').value='';$('reportStatus').textContent='';$('reportDialog').showModal();}));
  }
 }
 if(!user)$('detailActions').append(link('Sign in to join in','/auth.html','account-link'));
 if(!$('detailDialog').open)$('detailDialog').showModal();await loadComments(post.id);
}
async function loadComments(id){
 $('commentList').textContent='Loading replies…';try{const data=await UnifyAccount.request('post-details',{id});if(activePost?.id!==id)return;$('commentList').replaceChildren();if(!data.comments.length)$('commentList').append(node('p','No replies yet. Start a helpful conversation.','form-hint'));
 for(const comment of data.comments){const item=node('div',undefined,'comment');item.append(node('strong',comment.author),node('p',comment.body));if(user&&(user.id===comment.user_id||user.is_admin))item.append(button('Remove my reply',async()=>{await UnifyAccount.request('comment-delete',{id:comment.id});await loadComments(id);},'text-action'));$('commentList').append(item);}
 }catch(error){$('commentList').textContent=error.message;}
}
$('commentForm').onsubmit=async event=>{event.preventDefault();if(!needUser())return;await run(event.submitter,async()=>{await UnifyAccount.request('comment',{id:activePost.id,body:$('commentText').value});$('commentText').value='';await loadComments(activePost.id);});};
$('requestForm').onsubmit=async event=>{event.preventDefault();await run(event.submitter,async()=>{await UnifyAccount.request('request',{id:activePost.id,message:$('requestMessage').value,start_date:$('rentalStart').value,end_date:$('rentalEnd').value});$('requestFormSection').hidden=true;$('detailStatus').textContent='Request sent. Follow its status in your Requests page.';});};
$('reportForm').onsubmit=async event=>{event.preventDefault();const submit=event.submitter;submit.disabled=true;try{await UnifyAccount.request('report',{id:activePost.id,reason:$('reportReason').value});$('reportDialog').close();$('detailStatus').textContent='Report received. Thank you for helping care for the community.';}catch(error){$('reportStatus').textContent=error.message;}finally{submit.disabled=false;}};
async function loadRequests(){
 $('requestList').textContent='Loading your requests…';try{const data=await UnifyAccount.request('requests');$('requestList').replaceChildren();if(!data.requests.length){empty('Your next connection starts here.','Contact a listing author or share something of your own. Requests will appear here.',$('requestList'));return;}
 for(const request of data.requests){const owner=user.id===request.owner_id;const card=node('article',undefined,'request-card');card.append(node('h2',request.title),node('span',request.state,'request-state'),node('p',owner?`From ${request.requester}`:`To ${request.owner}`),node('p',request.message));if(request.start_date)card.append(node('p',`${request.start_date} to ${request.end_date}`));card.append(node('small',dateLabel(Number(request.created_at))));const actions=node('div',undefined,'request-actions');
 const reply=async state=>{await UnifyAccount.request('request-reply',{id:request.id,state});status('Request updated.');await loadRequests();};
 if(owner&&request.state==='pending')actions.append(button('Accept request',()=>reply('accepted')),button('Decline',()=>reply('declined')));
 if(!owner&&['pending','accepted'].includes(request.state))actions.append(button('Cancel request',()=>reply('cancelled')));card.append(actions);$('requestList').append(card);}
 }catch(error){$('requestList').textContent=error.message;}
}
async function loadReports(){
 $('reportList').textContent='Loading reports…';try{const data=await UnifyAccount.request('reports');$('reportList').replaceChildren();if(!data.reports.length)$('reportList').textContent='No reported posts.';
 for(const report of data.reports){const card=node('article',undefined,'request-card');card.append(node('h2',report.title),node('p',report.reason),node('small','Post status: '+report.state));if(report.state!=='hidden')card.append(button('Hide reported post',async()=>{await UnifyAccount.request('moderate',{id:report.post_id});await loadReports();}));$('reportList').append(card);}
 }catch(error){$('reportList').textContent=error.message;}
}
function guestGate(section){const box=node('div',undefined,'empty-state');box.append(node('span','♡'),node('h2','Your own little corner of Unify.'),node('p','Sign in to save posts, share with the community, and manage your requests.'),link('Sign in or create an account','/auth.html','account-link'));section.replaceChildren(box);}
async function navigate(){
 if(!ready)return;
 const deepLink=location.hash.slice(1);if(/^post=[a-f0-9]{32}$/.test(deepLink)){try{const data=await UnifyAccount.request('post',{id:deepLink.slice(5)});history.replaceState(null,'','#'+data.post.kind);await navigate();await showPost(data.post);}catch(error){history.replaceState(null,'','#home');await navigate();status(error.message,true);}return;}
 route=location.hash.slice(1)||'home';if(!['home','jobs','ai','health','profile','requests','saved','mine','moderation',...kindRoutes].includes(route))route='home';loadVersion++;
 for(const id of ['overview','board','jobsSection','aiSection','resources','requestsSection','profileSection','moderationSection'])$(id).hidden=true;
 document.querySelectorAll('[data-route]').forEach(item=>{if(item.dataset.route===route)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');});
 if(route==='home')$('overview').hidden=false;
 else if(route==='jobs')$('jobsSection').hidden=false;
 else if(route==='ai')$('aiSection').hidden=false;
 else if(route==='health')$('resources').hidden=false;
 else if(route==='profile'){
  $('profileSection').hidden=false;if(!user){$('profileForm').hidden=true;if(!$('profileSection').querySelector('.empty-state')){const box=node('div');guestGate(box);$('profileSection').append(box);}}else{$('profileForm').hidden=false;$('profileName').value=user.name;$('profileEmail').value=user.email;$('profileUniversity').value=user.university;$('profileCity').value=user.city;}
 }else if(route==='requests'){$('requestsSection').hidden=false;if(user)await loadRequests();else guestGate($('requestList'));}
 else if(route==='moderation'){$('moderationSection').hidden=false;if(user?.is_admin)await loadReports();else $('reportList').textContent='Administrator access is required.';}
 else{
  $('board').hidden=false;$('boardTitle').textContent=route==='saved'?'Good things, kept close.':route==='mine'?'What you’ve shared.':services[route].name;$('boardDescription').textContent=route==='saved'?'Posts you saved for another day.':route==='mine'?'Manage your listings, conversations, and activities.':services[route].description;
  $('createPost').hidden=route==='saved';if(['saved','mine'].includes(route)&&!user){guestGate($('postGrid'));$('loadMore').hidden=true;}else await loadPosts();
 }
}
$('applyFilters').onclick=()=>loadPosts();$('postSearch').onkeydown=event=>{if(event.key==='Enter')loadPosts();};$('citySearch').onkeydown=event=>{if(event.key==='Enter')loadPosts();};$('loadMore').onclick=()=>loadPosts(true);
window.addEventListener('hashchange',()=>{status('');$('postSearch').value='';$('citySearch').value='';navigate();});
document.querySelectorAll('.close-dialog').forEach(control=>control.onclick=()=>control.closest('dialog').close());
$('profileForm').onsubmit=async event=>{event.preventDefault();await run(event.submitter,async()=>{const data=await UnifyAccount.request('profile',{name:$('profileName').value,university:$('profileUniversity').value,city:$('profileCity').value});user=data.user;updateAccount();status('Your profile has been saved.');});};
$('logout').onclick=()=>run($('logout'),async()=>{await UnifyAccount.request('logout');location.assign('/auth.html');});
$('passwordResetLink').onclick=async event=>{event.preventDefault();if(!user)return;try{await UnifyAccount.request('forgot',{email:user.email});status('If eligible, a password reset link will arrive in your email shortly.');}catch(error){status(error.message,true);}};
(async()=>{
 if(location.hostname==='127.0.0.1'||location.hostname==='localhost'){
  const php=location.port==='8080'||location.port==='8081';const jobs=php?'http://127.0.0.1:8080/':'http://127.0.0.1:4173/';const ai=php?'http://127.0.0.1:8081/':'http://127.0.0.1:4174/';document.querySelectorAll('[data-jobs-url]').forEach(a=>a.href=jobs);document.querySelectorAll('[data-ai-url]').forEach(a=>a.href=ai);
 }
 try{const data=await UnifyAccount.session();user=data.user;}catch{status('Community services are not connected in this preview. You can still explore Jobs, AI, and the service overview.',true);}
 updateAccount();ready=true;await navigate();
})();
