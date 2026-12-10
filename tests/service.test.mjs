import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleChat} from '../lib/chat-service.mjs';
const KEY='AIza'+'a'.repeat(32);
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../drizzle/0000_chat.sql',import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
 const wrap=(query,args=[])=>({bind(...a){return wrap(query,a)},async first(){return sql.prepare(query).get(...args)||null},async all(){return {results:sql.prepare(query).all(...args)}},async run(){const r=sql.prepare(query).run(...args);return {meta:{changes:Number(r.changes)}}}});
 const DB={prepare:query=>wrap(query),async batch(items){sql.exec('BEGIN');try{const r=[];for(const item of items)r.push(await item.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
 const env={DB,OWNER_SETUP_TOKEN:'test-owner-secret',CONFIG_ENCRYPTION_KEY:'test-encryption-secret'};
 async function call(path,data,cookie,owner){
  const req=new Request('https://chat.test/api/'+path,{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Origin:'https://chat.test',...(cookie?{Cookie:cookie}:{}),...(owner?{Authorization:'Bearer '+owner}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})});
  const res=await handleChat(req,env,path);return {status:res.status,body:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 async function room(){const r=await call('setup',{title:'테스트 방',password:'password123',key:KEY,freeConfirmed:true},null,'test-owner-secret');assert.equal(r.status,200);return r.body.room}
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

