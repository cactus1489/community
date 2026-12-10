import {randomToken,decryptSecret,generateReply,ChatError} from './chat-core.mjs';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function scheduleAutomaticReply(env,room,execution){
 if(execution?.waitUntil) execution.waitUntil(runAutomaticReply(env,room).catch(()=>{}));
}
export async function runAutomaticReply(env,room,options={}){
 const deadline=Date.now()+25000;
 // Drain newly arrived human turns, within the Worker's background lifetime.
 // If the time/rate budget is exhausted, the durable cursor resumes on the next request.
 for(let turn=0;turn<3&&Date.now()<deadline-6000;turn++){
  const published=await oneTurn(env,room,{...options,deadline});
  if(!published)return;
  const pending=await env.DB.prepare('SELECT ai_pending_id,ai_cursor FROM rooms WHERE id=?').bind(room).first();
  if(!pending||pending.ai_pending_id<=pending.ai_cursor)return;
 }
}
async function oneTurn(env,room,{sleep=delay,fetcher=fetch,deadline}){
 const db=env.DB,now=Date.now(),day=new Date(now).toISOString().slice(0,10),minute=Math.floor(now/60000),lock=randomToken();
 const claim=await db.prepare("UPDATE rooms SET ai_lock=?,ai_lock_until=?,ai_count=CASE WHEN ai_day=? THEN ai_count+1 ELSE 1 END,ai_day=?,ai_minute_count=CASE WHEN ai_minute=? THEN ai_minute_count+1 ELSE 1 END,ai_minute=?,ai_notice='' WHERE id=? AND ai_pending_id>ai_cursor AND ai_lock_until<=? AND paused_day<>? AND (ai_day<>? OR ai_count<30) AND (ai_minute<>? OR ai_minute_count<3)").bind(lock,now+28000,day,day,minute,minute,room,now,day,day,minute).run();
 if(!claim.meta.changes)return false;
 let cutoff=0;
 try{
  for(let i=0;i<3;i++){
   const pending=await db.prepare('SELECT ai_pending_at FROM rooms WHERE id=?').bind(room).first();
   const remaining=pending.ai_pending_at+800-Date.now();
   if(remaining<=0)break;
   await sleep(Math.min(remaining,800));
  }
  const r=await db.prepare('SELECT encrypted_key FROM rooms WHERE id=?').bind(room).first();
  const rows=await db.prepare("SELECT id,nickname,role,text FROM messages WHERE room_id=? ORDER BY id DESC LIMIT 30").bind(room).all();
  const messages=rows.results.reverse();
  cutoff=Math.max(0,...messages.filter(m=>m.role==='human').map(m=>m.id));
  if(!cutoff)return false;
  const timeoutMs=Math.max(1000,Math.min(20000,deadline-Date.now()-1000));
  const reply=await generateReply(messages,await decryptSecret(r.encrypted_key,env.CONFIG_ENCRYPTION_KEY),fetcher,{timeoutMs});
  const publishedAt=Date.now(),client='ai-'+lock;
  const results=await db.batch([
   db.prepare("INSERT INTO messages(room_id,author_id,nickname,role,text,created_at,client_id) SELECT ?,'ai','제미나이','ai',?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE id=? AND ai_lock=? AND ai_lock_until>? AND ai_cursor<?)").bind(room,reply,publishedAt,client,room,lock,publishedAt,cutoff),
   db.prepare("UPDATE rooms SET ai_cursor=MAX(ai_cursor,?),ai_notice='' WHERE id=? AND ai_lock=? AND ai_lock_until>? AND EXISTS(SELECT 1 FROM messages WHERE room_id=? AND client_id=?)").bind(cutoff,room,lock,publishedAt,room,client)
  ]);
  return results[0].meta.changes>0;
 }catch(e){
  const message=e instanceof ChatError?e.message:'제미나이가 잠시 대화에 참여하지 못했어요. 이야기는 계속할 수 있어요.';
  if(!cutoff){const pending=await db.prepare('SELECT ai_pending_id FROM rooms WHERE id=?').bind(room).first();cutoff=pending?.ai_pending_id||0;}
  await db.prepare("UPDATE rooms SET ai_cursor=MAX(ai_cursor,?),ai_notice=?,paused_day=CASE WHEN ?='QUOTA' THEN ? ELSE paused_day END WHERE id=? AND ai_lock=? AND ai_lock_until>?").bind(cutoff,message.slice(0,1000),e.code||'',day,room,lock,Date.now()).run();
  return false;
 }finally{
  await db.prepare('UPDATE rooms SET ai_lock=NULL,ai_lock_until=0 WHERE id=? AND ai_lock=?').bind(room,lock).run();
 }
}
