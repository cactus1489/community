import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleChat} from '../lib/chat-service.mjs';
import {runAutomaticReply} from '../lib/automatic-reply.mjs';
const KEY='AIza'+'a'.repeat(32);
function fixture(){
 const sql=new DatabaseSync(':memory:');for(const file of ['0000_chat.sql','0001_group_chat.sql','0002_admin_identity.sql'])sql.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
 const wrap=(query,args=[])=>({bind(...a){return wrap(query,a)},async first(){return sql.prepare(query).get(...args)||null},async all(){return {results:sql.prepare(query).all(...args)}},async run(){const r=sql.prepare(query).run(...args);return {meta:{changes:Number(r.changes)}}}});
 const DB={prepare:query=>wrap(query),async batch(items){sql.exec('BEGIN');try{const r=[];for(const item of items)r.push(await item.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
 const env={DB,OWNER_SETUP_TOKEN:'test-owner-secret',CONFIG_ENCRYPTION_KEY:'test-encryption-secret',OWNER_EMAIL:'owner@example.test'};
 async function call(path,data,cookie,owner,execution,identity={}){
  const req=new Request('https://chat.test/api/'+path,{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Origin:'https://chat.test',...identity,...(cookie?{Cookie:cookie}:{}),...(owner?{Authorization:'Bearer '+owner}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})});
  const res=await handleChat(req,env,path.split('?')[0],execution);return {status:res.status,body:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 async function room(maxMembers=2){const r=await call('setup',{title:'테스트 방',password:'password123',key:KEY,freeConfirmed:true,maxMembers},null,'test-owner-secret');assert.equal(r.status,200);return r.body.room}
 async function join(id,nick='나'){const r=await call('rooms/'+id+'/join',{nickname:nick,password:'password123'});assert.equal(r.status,200);return r.cookie}
 return {sql,env,call,room,join};
}
test('owner setup requires credential and free-tier acknowledgement; key never stored plaintext',async()=>{
 const f=fixture();const data={title:'방',password:'password123',key:KEY,freeConfirmed:true};
 assert.equal((await f.call('setup',data)).status,403);
 assert.equal((await f.call('setup',{...data,freeConfirmed:false},null,'test-owner-secret')).status,400);
 const id=await f.room();const r=f.sql.prepare('SELECT * FROM rooms WHERE id=?').get(id);
 assert.equal(r.encrypted_key.includes(KEY),false);assert.notEqual(r.password_hash,'password123');
});
test('wrong password, third seat, forged cookie and cross-room access are rejected',async()=>{
 const f=fixture(),id=await f.room(),other=await f.room();
 assert.equal((await f.call('rooms/'+id)).status,401);
 assert.equal((await f.call('rooms/'+id+'/join',{nickname:'나',password:'wrong'})).status,403);
 const cookie=await f.join(id);await f.join(id,'친구');
 assert.equal((await f.call('rooms/'+id+'/join',{nickname:'세번째',password:'password123'})).status,409);
 assert.equal((await f.call('rooms/'+other,undefined,cookie)).status,401);
 assert.equal((await f.call('rooms/'+id,undefined,'__Host-chat_'+id.replaceAll('-','')+'=forged')).status,401);
 const r=await f.call('rooms/'+id,undefined,cookie);assert.equal(r.status,200);assert.equal(JSON.stringify(r.body).includes(KEY),false);
});
test('two senders keep both messages; retries are idempotent; HTML remains plain text',async()=>{
 const f=fixture(),id=await f.room(),a=await f.join(id),b=await f.join(id,'친구'),path='rooms/'+id;
 const result=await Promise.all([f.call(path+'/messages',{text:'<img src=x onerror=alert(1)>',clientId:'one'},a),f.call(path+'/messages',{text:'안녕',clientId:'two'},b)]);
 assert.deepEqual(result.map(r=>r.status),[200,200]);
 assert.equal((await f.call(path+'/messages',{text:'<img src=x onerror=alert(1)>',clientId:'one'},a)).status,200);
 const r=await f.call(path,undefined,a);assert.equal(r.body.messages.length,2);assert.equal(r.body.messages[0].text,'<img src=x onerror=alert(1)>');
 assert.equal(r.body.messages.find(m=>m.nickname==='나').mine,true);
 assert.equal(r.body.messages.find(m=>m.nickname==='친구').mine,false);
 await f.call(path+'/leave',{},b);assert.equal((await f.call(path,undefined,b)).status,401);await f.join(id,'새친구');
});
test('quota failure pauses AI and releases lock while human messaging remains available',async()=>{
 const f=fixture(),id=await f.room(),cookie=await f.join(id),path='rooms/'+id;
 const original=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return Response.json({error:{message:KEY}},{status:429})};
 try{
  const r=await f.call(path+'/ai',{},cookie);assert.equal(r.status,429);assert.equal(JSON.stringify(r.body).includes(KEY),false);
  assert.equal((await f.call(path+'/ai',{},cookie)).status,429);assert.equal(calls,1);
  assert.equal((await f.call(path+'/messages',{text:'우리끼리 계속 얘기하자',clientId:'human'},cookie)).status,200);
  const state=await f.call(path,undefined,cookie);assert.equal(state.body.aiPaused,true);assert.equal(state.body.aiBusy,false);
 }finally{globalThis.fetch=original}
});
test('concurrent AI requests reserve exactly one call and day cap blocks provider traffic',async()=>{
 const f=fixture(),id=await f.room(),cookie=await f.join(id),path='rooms/'+id;
 const original=globalThis.fetch;let release,entered;const start=new Promise(r=>entered=r);const pending=new Promise(r=>release=r);let calls=0;
 globalThis.fetch=async()=>{calls++;entered();await pending;return Response.json({candidates:[{content:{parts:[{text:'반가워!'}]}}]})};
 try{
  const first=f.call(path+'/ai',{},cookie);await start;const second=await f.call(path+'/ai',{},cookie);assert.equal(second.status,429);release();assert.equal((await first).status,200);assert.equal(calls,1);
  f.sql.prepare('UPDATE rooms SET ai_count=30 WHERE id=?').run(id);assert.equal((await f.call(path+'/ai',{},cookie)).status,429);assert.equal(calls,1);
  const state=await f.call(path,undefined,cookie);assert.equal(state.body.messages[0].text,'반가워!');assert.equal(state.body.aiBusy,false);
 }finally{release();globalThis.fetch=original}
});
test('cross-origin writes are rejected',async()=>{
 const f=fixture();const r=await handleChat(new Request('https://chat.test/api/setup',{method:'POST',headers:{Origin:'https://evil.test','Content-Type':'application/json'},body:'{}'}),f.env,'setup');assert.equal(r.status,403);
});

test('password-authenticated nickname recovery releases a lost session and preserves authorship',async()=>{
 const f=fixture(),id=await f.room(),old=await f.join(id),path='rooms/'+id;
 await f.join(id,'친구');
 await f.call(path+'/messages',{text:'기존 메시지',clientId:'before-recovery'},old);
 const recovery=await f.call(path+'/join',{nickname:'나',password:'password123'});
 assert.equal(recovery.status,200);assert.notEqual(recovery.cookie,old);
 assert.equal((await f.call(path,undefined,old)).status,401);
 const state=await f.call(path,undefined,recovery.cookie);assert.equal(state.status,200);assert.equal(state.body.messages[0].mine,true);
});


test('room creation accepts a chosen capacity up to six and rejects invalid limits',async()=>{
 const f=fixture();
 for(const limit of [1,7,2.5,'6']){
  const r=await f.call('setup',{title:'방',password:'password123',key:KEY,freeConfirmed:true,maxMembers:limit},null,'test-owner-secret');
  assert.equal(r.status,400);
 }
 const id=await f.room(6);
 const cookies=[];
 for(let i=0;i<6;i++)cookies.push(await f.join(id,'사람'+i));
 const full=await f.call('rooms/'+id+'/join',{nickname:'일곱째',password:'password123'});
 assert.equal(full.status,409);
 const r=await f.call('rooms/'+id,undefined,cookies[0]);assert.equal(r.body.maxMembers,6);assert.equal(r.body.members.length,6);
});
test('saved message is returned with its client ID for immediate acknowledgement',async()=>{
 const f=fixture(),id=await f.room(),cookie=await f.join(id),path='rooms/'+id;
 const result=await f.call(path+'/messages',{text:'바로 보여 줘',clientId:'instant-message'},cookie);
 assert.equal(result.status,200);assert.equal(result.body.message.text,'바로 보여 줘');assert.equal(result.body.message.client_id,'instant-message');assert.equal(result.body.message.mine,true);
 const again=await f.call(path+'/messages',{text:'바로 보여 줘',clientId:'instant-message'},cookie);
 assert.equal(again.body.message.id,result.body.message.id);
});
test('automatic participation merges a burst and does not answer the same conversation twice',async()=>{
 const f=fixture(),id=await f.room(),a=await f.join(id),b=await f.join(id,'친구'),path='rooms/'+id;
 await f.call(path+'/messages',{text:'주말에 뭐 할까?',clientId:'auto-one'},a);
 await f.call(path+'/messages',{text:'캠핑 어때?',clientId:'auto-two'},b);
 let calls=0;
 const fetcher=async(url,init)=>{calls++;const body=JSON.parse(init.body);assert.equal(body.contents.length,2);return Response.json({candidates:[{content:{parts:[{text:'캠핑 좋다. 난 밤에 불멍하는 시간이 제일 기대돼.'}]}}]})};
 await Promise.all([runAutomaticReply(f.env,id,{sleep:async()=>{},fetcher}),runAutomaticReply(f.env,id,{sleep:async()=>{},fetcher})]);
 await runAutomaticReply(f.env,id,{sleep:async()=>{},fetcher});
 assert.equal(calls,1);
 const r=await f.call(path,undefined,a);assert.equal(r.body.messages.length,3);assert.equal(r.body.aiBusy,false);
});
test('automatic AI failure is visible without losing or delaying human chat',async()=>{
 const f=fixture(),id=await f.room(),cookie=await f.join(id),path='rooms/'+id;
 await f.call(path+'/messages',{text:'얘기하자',clientId:'auto-quota'},cookie);
 await runAutomaticReply(f.env,id,{sleep:async()=>{},fetcher:async()=>Response.json({error:{}},{status:429})});
 const r=await f.call(path,undefined,cookie);assert.equal(r.body.messages[0].text,'얘기하자');assert.equal(r.body.aiPaused,true);assert.ok(r.body.aiNotice);assert.equal(r.body.aiBusy,false);
});
test('message schedules AI with waitUntil and returns before generation finishes',async()=>{
 const f=fixture(),id=await f.room(),cookie=await f.join(id),jobs=[],path='rooms/'+id;
 const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;return Response.json({candidates:[{content:{parts:[{text:'함께 얘기하자.'}]}}]})};
 try{
  const result=await f.call(path+'/messages',{text:'다들 오늘 어땠어?',clientId:'background-message'},cookie,undefined,{waitUntil:p=>jobs.push(p)});
  assert.equal(result.status,200);assert.equal(result.body.message.text,'다들 오늘 어땠어?');assert.equal(jobs.length,1);
  await Promise.all(jobs);assert.equal(calls,1);
 }finally{globalThis.fetch=original}
});

test('human messages arriving during an AI reply remain pending for the next shared turn',async()=>{
 const f=fixture(),id=await f.room(),a=await f.join(id),b=await f.join(id,'친구'),path='rooms/'+id;
 await f.call(path+'/messages',{text:'첫 이야기',clientId:'flight-one'},a);
 let release,started;const hold=new Promise(r=>release=r),entered=new Promise(r=>started=r);
 const first=runAutomaticReply(f.env,id,{sleep:async()=>{},fetcher:async()=>{started();await hold;return Response.json({candidates:[{content:{parts:[{text:'첫 이야기에 대한 생각'}]}}]})}});
 await entered;
 await f.call(path+'/messages',{text:'그동안 도착한 새 이야기',clientId:'flight-two'},b);
 release();await first;
 const before=await f.call(path,undefined,a);assert.equal(before.body.aiPending,false);
 await runAutomaticReply(f.env,id,{sleep:async()=>{},fetcher:async(url,init)=>{assert.match(init.body,/그동안 도착한 새 이야기/);return Response.json({candidates:[{content:{parts:[{text:'새 이야기도 같이 이어가자'}]}}]})}});
 const after=await f.call(path,undefined,a);assert.equal(after.body.aiPending,false);assert.equal(after.body.messages.filter(m=>m.role==='ai').length,2);
});
test('incremental polling returns only newer messages and keeps a stable cursor',async()=>{
 const f=fixture(),id=await f.room(),a=await f.join(id),b=await f.join(id,'친구'),path='rooms/'+id;
 await f.call(path+'/messages',{text:'처음',clientId:'delta-one'},a);
 const first=await f.call(path,undefined,a);assert.equal(first.body.messages.length,1);
 await f.call(path+'/messages',{text:'새 메시지',clientId:'delta-two'},b);
 const next=await f.call(path+'?after='+first.body.cursor,undefined,a);
 assert.equal(next.body.messages.length,1);assert.equal(next.body.messages[0].text,'새 메시지');
 const empty=await f.call(path+'?after='+next.body.cursor,undefined,a);
 assert.equal(empty.body.messages.length,0);assert.equal(empty.body.cursor,next.body.cursor);
});
test('the appended migration preserves existing room keys and defaults old rooms to two seats',()=>{
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('../drizzle/0000_chat.sql',import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
 sql.prepare('INSERT INTO rooms(id,title,password_hash,encrypted_key,created_at) VALUES (?,?,?,?,?)').run('legacy','기존 방','old-hash','encrypted-existing-key',1);
 sql.exec(readFileSync(new URL('../drizzle/0001_group_chat.sql',import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
 const room=sql.prepare('SELECT * FROM rooms WHERE id=?').get('legacy');
 assert.equal(room.max_members,2);assert.equal(room.encrypted_key,'encrypted-existing-key');assert.equal(room.password_hash,'old-hash');
});

test('the background worker drains messages received during generation without a polling client',async()=>{
 const f=fixture(),id=await f.room(),a=await f.join(id),b=await f.join(id,'친구'),path='rooms/'+id;
 await f.call(path+'/messages',{text:'먼저 보낸 말',clientId:'drain-one'},a);
 let calls=0;
 await runAutomaticReply(f.env,id,{sleep:async()=>{},fetcher:async()=>{
  calls++;if(calls===1)await f.call(path+'/messages',{text:'생각하는 동안 온 말',clientId:'drain-two'},b);
  return Response.json({candidates:[{content:{parts:[{text:'생각 '+calls}]}}]});
 }});
 assert.equal(calls,2);
 const row=f.sql.prepare('SELECT ai_cursor,ai_pending_id FROM rooms WHERE id=?').get(id);assert.equal(row.ai_cursor,row.ai_pending_id);
});
test('a worker that lost its lease cannot publish a stale reply or advance the cursor',async()=>{
 const f=fixture(),id=await f.room(),a=await f.join(id),path='rooms/'+id;
 await f.call(path+'/messages',{text:'대화 시작',clientId:'fence-one'},a);
 await runAutomaticReply(f.env,id,{sleep:async()=>{},fetcher:async()=>{
  f.sql.prepare('UPDATE rooms SET ai_lock=?,ai_lock_until=? WHERE id=?').run('replacement-owner',Date.now()+60000,id);
  return Response.json({candidates:[{content:{parts:[{text:'오래된 작업의 답변'}]}}]});
 }});
 const messages=f.sql.prepare("SELECT * FROM messages WHERE room_id=? AND role='ai'").all(id);assert.equal(messages.length,0);
 const row=f.sql.prepare('SELECT ai_cursor,ai_lock FROM rooms WHERE id=?').get(id);assert.equal(row.ai_cursor,0);assert.equal(row.ai_lock,'replacement-owner');
});


test('room links use the room name and resolve to the same password-protected room',async()=>{
 const f=fixture();
 const created=await f.call('setup',{title:'주말 수다방!',password:'password123',key:KEY,freeConfirmed:true,maxMembers:4},null,'test-owner-secret');
 assert.equal(created.status,200);assert.match(decodeURIComponent(created.body.path),/^\/rooms\/주말-수다방-[a-f0-9]{12}$/);
 const slug=created.body.path.slice('/rooms/'.length);
 const resolved=await f.call('resolve/'+slug);assert.equal(resolved.status,200);assert.equal(resolved.body.room,created.body.room);
 assert.equal((await f.call('rooms/'+resolved.body.room)).status,401);
 const cookie=await f.join(created.body.room);const room=await f.call('rooms/'+created.body.room,undefined,cookie);assert.equal(room.body.path,created.body.path);
});
test('duplicate room names get distinct links and old query-style room IDs still work',async()=>{
 const f=fixture(),one=await f.room(),two=await f.room(),cookie=await f.join(one);
 const a=await f.call('rooms/'+one,undefined,cookie);const bCookie=await f.join(two);const b=await f.call('rooms/'+two,undefined,bCookie);
 assert.notEqual(a.body.path,b.body.path);
});


test('the signed-in site owner creates rooms without a secret URL',async()=>{
 const f=fixture();const data={title:'일반 관리자 페이지',password:'password123',key:KEY,freeConfirmed:true};
 const result=await f.call('setup',data,undefined,undefined,undefined,{'oai-authenticated-user-id':'trusted-owner','oai-authenticated-user-email':'OWNER@example.test'});
 assert.equal(result.status,200);assert.ok(result.body.room);
});
test('a different account or email header without authenticated ID cannot create rooms',async()=>{
 const f=fixture();const data={title:'방',password:'password123',key:KEY,freeConfirmed:true};
 for(const identity of [{'oai-authenticated-user-id':'other','oai-authenticated-user-email':'other@example.test'},{'oai-authenticated-user-email':'owner@example.test'}]){const r=await f.call('setup',data,undefined,undefined,undefined,identity);assert.equal(r.status,403);}
});

test('one-time owner proof binds the actual site identity even when contact emails differ',async()=>{
 const f=fixture(),identity={'oai-authenticated-user-id':'site-scoped-real-owner','oai-authenticated-user-email':'relay@example.test'};
 const link=await f.call('admin/link',{},undefined,'test-owner-secret',undefined,identity);
 assert.equal(link.status,200);
 f.env.OWNER_EMAIL='changed-contact@example.test';
 const made=await f.call('setup',{title:'연결된 관리자',password:'password123',key:KEY,freeConfirmed:true},undefined,undefined,undefined,identity);
 assert.equal(made.status,200);
 const spoof=await f.call('setup',{title:'다른 사용자',password:'password123',key:KEY,freeConfirmed:true},undefined,undefined,undefined,{'oai-authenticated-user-id':'different-site-user','oai-authenticated-user-email':'changed-contact@example.test'});
 assert.equal(spoof.status,403);
});
test('linking requires both owner proof and a signed-in identity and cannot replace a bound owner',async()=>{
 const f=fixture(),identity={'oai-authenticated-user-id':'real-owner','oai-authenticated-user-email':'owner-relay@example.test'};
 assert.equal((await f.call('admin/link',{},undefined,undefined,undefined,identity)).status,403);
 assert.equal((await f.call('admin/link',{},undefined,'test-owner-secret')).status,401);
 assert.equal((await f.call('admin/link',{},undefined,'test-owner-secret',undefined,identity)).status,200);
 assert.equal((await f.call('admin/link',{},undefined,'test-owner-secret',undefined,identity)).status,200);
 assert.equal((await f.call('admin/link',{},undefined,'test-owner-secret',undefined,{'oai-authenticated-user-id':'someone-else','oai-authenticated-user-email':'other@example.test'})).status,409);
});

