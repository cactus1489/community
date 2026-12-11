import {isOwnerUser,linkOwnerIdentity} from './admin-auth.mjs';
import {scheduleAutomaticReply} from './automatic-reply.mjs';
import {ChatError,cleanText,randomToken,digest,equal,hashPassword,verifyPassword,encryptSecret,decryptSecret,generateReply,MODEL,makeRoomSlug,roomPath} from './chat-core.mjs';
const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
const cookieName=room=>'__Host-chat_'+room.replaceAll('-','');
const cookie=(room,token,age=604800)=>cookieName(room)+'='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+age;
async function body(req) { const text=await req.text(); if(text.length>16000) throw new ChatError('입력이 너무 길어요.',413); try{return JSON.parse(text);}catch{throw new ChatError('잘못된 요청이에요.');} }
async function session(req,db,room,now) {
 const name=cookieName(room);
 const token=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
 if(!token) throw new ChatError('방 비밀번호로 다시 입장해 주세요.',401);
 const s=await db.prepare('SELECT * FROM sessions WHERE token_hash=? AND room_id=? AND expires>?').bind(await digest(token),room,now).first();
 if(!s) throw new ChatError('입장 정보가 만료됐어요. 다시 입장해 주세요.',401);
 return s;
}
async function owner(req,env) {
 if(!env.CONFIG_ENCRYPTION_KEY) throw new ChatError('서버의 초기 설정이 필요해요.',503);
 if(await isOwnerUser(env,req.headers.get('oai-authenticated-user-id'),req.headers.get('oai-authenticated-user-email')))return;
 const token=req.headers.get('authorization')?.replace(/^Bearer /,'');
 if(!token||!env.OWNER_SETUP_TOKEN||!equal(await digest(token),await digest(env.OWNER_SETUP_TOKEN))) throw new ChatError('관리자 계정으로 로그인해 주세요.',403);
}
export async function handleChat(req,env,path,execution) {
 try {
  const db=env.DB; if(!db) throw new ChatError('메시지 저장소가 아직 준비되지 않았어요.',503);
  const url=new URL(req.url),now=Date.now();
  if(req.method!=='GET') {
   const origin=req.headers.get('origin'); if(origin&&origin!==url.origin) throw new ChatError('허용되지 않은 요청이에요.',403);
   if(!req.headers.get('content-type')?.startsWith('application/json')) throw new ChatError('JSON 요청이 필요해요.',415);
  }
  if(path==='admin/link'&&req.method==='POST')return json(await linkOwnerIdentity(req,env));
  if(path==='setup'&&req.method==='POST') {
   await owner(req,env); const data=await body(req);
   const title=cleanText(data.title,40),password=cleanText(data.password,128),key=cleanText(data.key,200);
   if(password.length<8) throw new ChatError('방 비밀번호는 8자 이상으로 정해 주세요.');
   if(data.freeConfirmed!==true) throw new ChatError('결제가 연결되지 않은 무료 프로젝트인지 확인해 주세요.');
   if(!/^AIza[A-Za-z0-9_-]{20,}$/.test(key)) throw new ChatError('Google AI Studio에서 발급한 API 키를 확인해 주세요.');
   const maxMembers=data.maxMembers??2; if(!Number.isInteger(maxMembers)||maxMembers<2||maxMembers>6) throw new ChatError('참여 인원은 2명부터 6명까지 선택해 주세요.');
   const room=crypto.randomUUID();
   await db.prepare('INSERT INTO rooms (id,title,password_hash,encrypted_key,created_at,max_members,path_slug) VALUES (?,?,?,?,?,?,?)').bind(room,title,await hashPassword(password),await encryptSecret(key,env.CONFIG_ENCRYPTION_KEY),now,maxMembers,makeRoomSlug(title,room)).run();
   return json({room,title,model:MODEL,path:roomPath(makeRoomSlug(title,room))});
  }
  if(path.startsWith('resolve/')&&req.method==='GET'){
   let slug;try{slug=decodeURIComponent(path.slice(8));}catch{throw new ChatError('주소를 확인해 주세요.',404);}
   const found=await db.prepare('SELECT id FROM rooms WHERE path_slug=?').bind(slug).first();
   if(!found)throw new ChatError('존재하지 않는 채팅방이에요.',404);
   return json({room:found.id});
  }
  const parts=path.split('/'), room=parts[1],action=parts[2];
  if(parts[0]!=='rooms'||!room||!/^[-a-f0-9]{36}$/.test(room)) return json({error:'찾을 수 없는 주소예요.'},404);
  const r=await db.prepare('SELECT * FROM rooms WHERE id=?').bind(room).first();
  if(!r) throw new ChatError('존재하지 않는 채팅방이에요.',404);
  if(!r.path_slug){r.path_slug=makeRoomSlug(r.title,r.id);await db.prepare('UPDATE rooms SET path_slug=? WHERE id=? AND path_slug IS NULL').bind(r.path_slug,room).run();}
  if(action==='join'&&req.method==='POST') {
   const ip=req.headers.get('cf-connecting-ip')||'unknown';
   const bucket=await digest(ip+':'+room+':'+Math.floor(now/600000));
   await db.prepare('INSERT INTO join_attempts(bucket,count,expires) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1').bind(bucket,now+600000).run();
   const attempts=await db.prepare('SELECT count FROM join_attempts WHERE bucket=?').bind(bucket).first();
   if(attempts.count>10) throw new ChatError('입장 시도가 많아요. 10분 뒤 다시 시도해 주세요.',429);
   const data=await body(req),nickname=cleanText(data.nickname,16),password=cleanText(data.password,128);
   if(/^(제미나이|gemini|시스템)$/i.test(nickname)) throw new ChatError('다른 닉네임을 사용해 주세요.');
   if(!await verifyPassword(password,r.password_hash)) throw new ChatError('방 비밀번호가 맞지 않아요.',403);
   // Reuse an authenticated seat across page reloads.
   try { const s=await session(req,db,room,now); if(s.nickname===nickname) return json({nickname,title:r.title}); } catch(e) { if(!(e instanceof ChatError)||e.status!==401) throw e; }
   await db.batch([db.prepare('DELETE FROM sessions WHERE expires<?').bind(now),db.prepare('DELETE FROM join_attempts WHERE expires<?').bind(now)]);
   const token=randomToken(),hash=await digest(token);
   const result=await db.prepare('INSERT INTO sessions(token_hash,room_id,nickname,identity_id,expires,last_seen) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM sessions WHERE room_id=?)<(SELECT max_members FROM rooms WHERE id=?) OR EXISTS(SELECT 1 FROM sessions WHERE room_id=? AND nickname=?) ON CONFLICT(room_id,nickname) DO UPDATE SET token_hash=excluded.token_hash,expires=excluded.expires,last_seen=excluded.last_seen').bind(hash,room,nickname,randomToken(),now+604800000,now,room,room,room,nickname).run();
   if(!result.meta.changes) throw new ChatError('입장 가능한 인원이 모두 찼어요. 기존 기기에서 나가기를 눌러 주세요.',409);
   return json({nickname,title:r.title},200,{'Set-Cookie':cookie(room,token)});
  }
  const s=await session(req,db,room,now);
  if(!action&&req.method==='GET') {
   if(now-s.last_seen>5000)await db.prepare('UPDATE sessions SET last_seen=? WHERE token_hash=?').bind(now,s.token_hash).run();
   const after=Number(url.searchParams.get('after')||0); if(!Number.isSafeInteger(after)||after<0)throw new ChatError('메시지 위치가 올바르지 않아요.');
   const msgs=await db.prepare('SELECT id,nickname,role,text,created_at,author_id,client_id FROM messages WHERE room_id=? AND id>? ORDER BY id DESC LIMIT 500').bind(room,after).all();
   const members=await db.prepare('SELECT nickname,last_seen FROM sessions WHERE room_id=? AND expires>? ORDER BY nickname').bind(room,now).all();
   if(r.ai_pending_id>r.ai_cursor)scheduleAutomaticReply(env,room,execution);
   const day=new Date(now).toISOString().slice(0,10),minute=Math.floor(now/60000);
   return json({path:roomPath(r.path_slug),maxMembers:r.max_members,cursor:msgs.results[0]?.id||after,aiPending:r.ai_pending_id>r.ai_cursor,aiNotice:r.ai_notice||(r.ai_pending_id>r.ai_cursor&&r.ai_day===day&&r.ai_count>=30?'제미나이의 오늘 참여 한도에 도달했어요.':r.ai_pending_id>r.ai_cursor&&r.ai_minute===minute&&r.ai_minute_count>=3&&r.ai_lock_until<=now?'제미나이가 잠시 쉬고 있어요. 대화는 계속할 수 있어요.':''),title:r.title,nickname:s.nickname,messages:msgs.results.reverse().map(m=>({...m,mine:m.author_id===s.identity_id,author_id:undefined})),members:members.results.map(m=>({nickname:m.nickname,online:now-m.last_seen<15000})),aiBusy:r.ai_lock_until>now,aiPaused:r.paused_day===new Date(now).toISOString().slice(0,10),aiCount:r.ai_day===new Date(now).toISOString().slice(0,10)?r.ai_count:0,model:MODEL});
  }
  if(action==='leave'&&req.method==='POST') {
   await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(s.token_hash).run();
   return json({ok:true},200,{'Set-Cookie':cookie(room,'',0)});
  }
  if(action==='messages'&&req.method==='POST') {
   const data=await body(req),text=cleanText(data.text,2000),client=cleanText(data.clientId,80);
   if(!/^[a-zA-Z0-9-]+$/.test(client)) throw new ChatError('메시지 번호가 잘못됐어요.');
   const previous=await db.prepare('SELECT id,author_id,nickname,role,text,created_at,client_id FROM messages WHERE room_id=? AND client_id=?').bind(room,client).first();
   if(previous) {if(previous.author_id!==s.identity_id) throw new ChatError('메시지 번호가 겹쳤어요. 다시 보내 주세요.',409);scheduleAutomaticReply(env,room,execution);return json({ok:true,message:{...previous,mine:true,author_id:undefined}});}
   const gate=await db.prepare('UPDATE sessions SET last_send=? WHERE token_hash=? AND last_send<=?').bind(now,s.token_hash,now-100).run();
   if(!gate.meta.changes) throw new ChatError('메시지를 조금 천천히 보내 주세요.',429);
   await db.batch([
    db.prepare("INSERT OR IGNORE INTO messages(room_id,author_id,nickname,role,text,created_at,client_id) VALUES (?,?,?,'human',?,?,?)").bind(room,s.identity_id,s.nickname,text,now,client),
    db.prepare('UPDATE rooms SET ai_pending_id=(SELECT COALESCE(MAX(id),0) FROM messages WHERE room_id=? AND role=?),ai_pending_at=? WHERE id=?').bind(room,'human',now,room),
    db.prepare('DELETE FROM messages WHERE room_id=? AND id NOT IN (SELECT id FROM messages WHERE room_id=? ORDER BY id DESC LIMIT 500)').bind(room,room)
   ]);
   const message=await db.prepare('SELECT id,nickname,role,text,created_at,client_id FROM messages WHERE room_id=? AND client_id=?').bind(room,client).first();
   scheduleAutomaticReply(env,room,execution);
   return json({ok:true,message:{...message,mine:true}});
  }
  if(action==='ai'&&req.method==='POST') {
   const day=new Date(now).toISOString().slice(0,10),minute=Math.floor(now/60000),lock=randomToken();
   const result=await db.prepare("UPDATE rooms SET ai_lock=?,ai_lock_until=?,ai_count=CASE WHEN ai_day=? THEN ai_count+1 ELSE 1 END,ai_day=?,ai_minute_count=CASE WHEN ai_minute=? THEN ai_minute_count+1 ELSE 1 END,ai_minute=? WHERE id=? AND ai_lock_until<=? AND paused_day<>? AND (ai_day<>? OR ai_count<30) AND (ai_minute<>? OR ai_minute_count<3)").bind(lock,now+60000,day,day,minute,minute,room,now,day,day,minute).run();
   if(!result.meta.changes) throw new ChatError('AI가 답변 중이거나 호출 한도에 도달했어요. 잠시 뒤 다시 불러 주세요.',429,'AI_LIMIT');
   try {
    const msgs=await db.prepare('SELECT nickname,role,text FROM messages WHERE room_id=? ORDER BY id DESC LIMIT 30').bind(room).all();
    const reply=await generateReply(msgs.results.reverse(),await decryptSecret(r.encrypted_key,env.CONFIG_ENCRYPTION_KEY));
    await db.prepare("INSERT INTO messages(room_id,author_id,nickname,role,text,created_at,client_id) VALUES (?,'ai','제미나이','ai',?,?,?)").bind(room,reply,Date.now(),'ai-'+lock).run();
    return json({ok:true});
   } catch(e) {
    if(e.code==='QUOTA') await db.prepare('UPDATE rooms SET paused_day=? WHERE id=?').bind(day,room).run();
    throw e;
   } finally { await db.prepare("UPDATE rooms SET ai_lock=NULL,ai_lock_until=0 WHERE id=? AND ai_lock=?").bind(room,lock).run(); }
  }
  return json({error:'찾을 수 없는 기능이에요.'},404);
 } catch(e) { if(e instanceof ChatError) return json({error:e.message,code:e.code},e.status); return json({error:'서버 연결에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.'},500); }
}
