export async function testNetwork({owner,third,guest,check,photo}) {
  const a=(await owner.call("session")).data.user.id;
  const b=(await third.call("session")).data.user.id;
  const settings={discoverable:true,show_university:false,show_city:false};
  for(const [question,expected]of [
    ['How do I find someone on Unify, connect with them and start a personal chat?','there are no interest filters'],
    ['How do I use the Inbox?','Search conversations'],
    ['How do I manage notifications?','Unread, Connections, Messages or Activity'],
    ['How do I add a profile photo on Unify?','Save photo']
  ]){
    const help=await guest.call('chat',{message:question,history:[]});
    check(help.status===200&&help.data.category==='app-help'&&help.data.sources.length===0&&help.data.reply.includes(expected),'Service help uses exact interface instructions without private data or a provider');
  }
  check((await guest.call("people",{})).status===401,"Directory requires sign-in");
  let directory=(await owner.call("people",{})).data.people;
  check(directory.some(p=>p.id===b)&&!directory.some(p=>p.id===a),"Directory includes verified non-posters and excludes self");
  check(directory.every(p=>!p.email&&!p.password_hash&&!p.university&&!p.city),"Directory hides private fields by default");
  check((await third.call("network-settings",{settings:{...settings,discoverable:"yes"}})).status===422,"Privacy settings require booleans");
  await third.call("network-settings",{settings:{...settings,discoverable:false}});
  check(!(await owner.call("people",{})).data.people.some(p=>p.id===b),"Opted-out member is not discoverable");
  check((await owner.call("connection-start",{user_id:b})).status===404,"Hidden member cannot receive new directory requests");
  await third.call("network-settings",{settings});
  check(!(await third.call("people",{search:"Test University"})).data.people.some(p=>p.id===a),"Unshared university cannot be searched");
  await owner.call("network-settings",{settings:{...settings,show_university:true}});
  check((await third.call("people",{search:"Test University"})).data.people.some(p=>p.id===a&&p.university==="Test University"),"Shared university is searchable");
  check((await owner.call("people",{search:"%%"})).data.people.length===0,"Directory treats SQL wildcard input literally");
  let start=await owner.call("connection-start",{user_id:b});
  check(start.status===200&&start.data.state==="pending","Connection request works without a note");
  const id=start.data.id;
  check((await third.call("connection-start",{user_id:a})).data.state==="pending","Crossed requests do not bypass acceptance");
  check((await owner.call("connections",{view:"sent"})).data.people.some(p=>p.id===b),"Sender sees pending request separately");
  check((await third.call("connections",{view:"received"})).data.people.some(p=>p.id===a),"Recipient sees incoming request separately");
  check(!(await owner.call("inbox",{kind:"direct"})).data.threads.some(t=>t.id===id),"Pending requests do not clutter personal Inbox");
  check((await third.call("connection-cancel",{id})).status===403,"Recipient cannot withdraw sender's request");
  check((await owner.call("connection-cancel",{id})).status===200,"Sender can withdraw request");
  check((await third.call("connection-decide",{id,decision:"accepted"})).status===403,"Withdrawn request cannot be accepted");
  check((await owner.call("connection-start",{user_id:b,message:"Hello again"})).data.id===id,"Reconnect reuses pair without duplicate threads");
  await third.call("connection-decide",{id,decision:"accepted"});
  check((await owner.call("connections",{view:"accepted"})).data.people.some(p=>p.id===b&&p.connection.can_message),"Accepted connection enables messaging");
  const key="ab".repeat(16);
  await owner.call("social-send",{id,message:"Retry-safe message",request_id:key});
  await owner.call("social-send",{id,message:"Retry-safe message",request_id:key});
  check((await third.call("social-thread",{id})).data.messages.filter(m=>m.body==="Retry-safe message").length===1,"Retried message identifier is stored once");
  check((await owner.call("inbox",{kind:"direct",search:"Third"})).data.threads.some(t=>t.id===id),"Personal Inbox supports name search");
  let notices=(await third.call("notifications",{filter:"messages"})).data.notifications;
  check(notices.length>0&&notices.every(n=>n.kind==="message"||n.kind==="activity-message"),"Message notification filter excludes other activity");
  const old=notices.find(n=>n.target_id===id);
  await owner.call("social-send",{id,message:"Newer notification"});
  await third.call("notification-read",{id:old.id,revision:old.revision});
  check(!(await third.call("notifications",{filter:"messages"})).data.notifications.find(n=>n.id===old.id).read_at,"Stale read action does not clear a newer notification");
  check((await owner.call("connection-remove",{id})).status===200,"Member can remove accepted connection");
  check((await third.call("social-send",{id,message:"After removal"})).status===403,"Removed connection keeps chat read-only");
  check((await third.call("social-thread",{id})).data.messages.length>=3,"Removal retains conversation history");
  check((await owner.call("profile-photo-upload",{image:Buffer.from("<svg/>").toString("base64")})).status===422,"Non-photo payload is rejected");
  const original=Buffer.from(photo,"base64");
  const metadata=Buffer.from("private-location-test");
  const comment=Buffer.concat([Buffer.from([255,254,0,metadata.length+2]),metadata]);
  const tagged=Buffer.concat([original.subarray(0,2),comment,original.subarray(2)]);
  const uploaded=await owner.call("profile-photo-upload",{image:tagged.toString("base64")});
  check(uploaded.status===200&&uploaded.data.photo_version>0,"Photo is decoded and re-encoded server-side");
  check((await third.call("avatar&user_id="+a)).headers.get("content-type")==="image/jpeg","Signed-in member can load discoverable JPEG avatar");
  check(!(await owner.call("avatar&user_id="+a)).data.image.includes(metadata),"Stored photo strips comment metadata");
  if(process.env.UNIFY_TEST_NO_GD){
    check((await owner.call("profile-photo-upload",{image:Buffer.concat([original,Buffer.from("trailing data")]).toString("base64")})).status===422,"JPEG fallback rejects trailing payloads");
    check((await owner.call("profile-photo-upload",{image:original.subarray(0,100).toString("base64")})).status===422,"JPEG fallback rejects truncated streams");
  }
  check((await guest.call("avatar&user_id="+a)).status===401,"Avatar is not publicly accessible");
  await third.call("block-user",{user_id:a,enabled:true});
  check((await third.call("avatar&user_id="+a)).status===404,"Blocking hides avatar");
  await third.call("block-user",{user_id:a,enabled:false});
  await owner.call("profile-photo-delete",{});
  check((await owner.call("network-settings",{})).data.photo_version===0,"Owner can delete their profile photo");
  await owner.call("network-settings",{settings});
}
