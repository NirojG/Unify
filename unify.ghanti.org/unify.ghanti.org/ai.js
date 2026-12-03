'use strict';
const el=id=>document.getElementById(id);
const input=el('message'),messages=el('messages'),status=el('chatStatus');
let history=[],moduleName='general',busy=false,controller=null,voiceInteraction=false;
const recognitionClass=window.SpeechRecognition||window.webkitSpeechRecognition;
const recognition=recognitionClass?new recognitionClass():null;
function scrollToLatest(){el('conversation').scrollTo({top:el('conversation').scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
function addMessage(role,text,actions=[]){
 const article=document.createElement('article');article.className=`message ${role}`;
 const avatar=document.createElement('span');avatar.className='message-avatar';avatar.textContent='✦';avatar.setAttribute('aria-hidden','true');
 const content=document.createElement('div');content.className='message-content';
 const label=document.createElement('p');label.className='message-label';label.textContent=role==='user'?'You':'UnifyAI';
 const body=document.createElement('div');body.className='message-body';body.textContent=text;
 content.append(label,body);
 if(Array.isArray(actions)){
  const buttons=document.createElement('div');buttons.className='response-actions';
  for(const action of actions.slice(0,3)){if(typeof action!=='string'||action.length>200)continue;const button=document.createElement('button');button.type='button';button.textContent=action;button.onclick=()=>send(action);buttons.append(button);}
  content.append(buttons);
 }
 article.append(avatar,content);messages.append(article);scrollToLatest();return article;
}
function setBusy(value){busy=value;el('send').disabled=value;el('voice').disabled=value;el('newChat').disabled=value;document.querySelectorAll('[data-prompt],.response-actions button').forEach(button=>button.disabled=value);messages.setAttribute('aria-busy',String(value));}
async function send(text){
 text=text.trim();if(busy||!text)return;if(text.length>4000){status.textContent='Please keep your message under 4,000 characters.';return;}
 el('welcome').hidden=true;addMessage('user',text);input.value='';input.style.height='auto';setBusy(true);status.textContent='UnifyAI is thinking…';
 const pending=addMessage('pending','Thinking through your next step…');controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),30000);
 try{
  const response=await fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text,current_module:moduleName,history:history.slice(-6)}),signal:controller.signal});
  if(!response.ok)throw Error('service');const data=await response.json();
  if(typeof data.reply!=='string'||!data.reply.trim()||data.reply.length>30000)throw Error('format');
  pending.remove();addMessage('assistant',data.reply,data.suggested_actions);history.push({sender:'user',text},{sender:'assistant',text:data.reply});history=history.slice(-6);
  if(typeof data.category==='string')moduleName=data.category;
  if(voiceInteraction&&window.speechSynthesis){const speech=new SpeechSynthesisUtterance(data.reply);speech.lang='en-GB';window.speechSynthesis.speak(speech);}
  status.textContent='';
 }catch(error){pending.remove();addMessage('error',error.name==='AbortError'?'That took longer than expected. Please try again.':'UnifyAI is temporarily unavailable. Please try again shortly.');status.textContent='Your message was not added to the conversation history.';input.value=text;}
 finally{clearTimeout(timeout);controller=null;setBusy(false);voiceInteraction=false;input.focus();}
}
el('chatForm').addEventListener('submit',event=>{event.preventDefault();voiceInteraction=false;send(input.value);});
document.querySelectorAll('[data-prompt]').forEach(button=>button.addEventListener('click',()=>{voiceInteraction=false;send(button.dataset.prompt);}));
input.addEventListener('input',()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,160)+'px';});
input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();voiceInteraction=false;send(input.value);}});
el('newChat').onclick=()=>{if(busy)return;history=[];moduleName='general';messages.replaceChildren();el('welcome').hidden=false;status.textContent='New conversation started.';input.value='';input.style.height='auto';window.speechSynthesis?.cancel();input.focus();};
if(recognition){
 recognition.lang='en-GB';recognition.continuous=false;recognition.interimResults=false;el('voice').hidden=false;
 el('voice').onclick=()=>{if(busy)return;if(el('voice').getAttribute('aria-pressed')==='true'){recognition.stop();return;}window.speechSynthesis?.cancel();try{recognition.start();}catch{status.textContent='Voice input could not start. You can type your question instead.';}};
 recognition.onstart=()=>{el('voice').setAttribute('aria-pressed','true');status.textContent='Listening. Tap the microphone again to stop.';};
 recognition.onend=()=>{el('voice').setAttribute('aria-pressed','false');if(!busy)status.textContent='';};
 recognition.onerror=()=>{el('voice').setAttribute('aria-pressed','false');status.textContent='Voice input is unavailable. You can type your question instead.';};
 recognition.onresult=event=>{voiceInteraction=true;send(event.results[0][0].transcript);};
}
