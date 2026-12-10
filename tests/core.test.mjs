import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });
const core = await import('../lib/chat-core.mjs');

test('room password hash rejects wrong password and salts equal passwords', async()=>{
 const a=await core.hashPassword('移쒓뎄鍮꾨?踰덊샇123'); const b=await core.hashPassword('移쒓뎄鍮꾨?踰덊샇123');
 assert.notEqual(a,b); assert.equal(await core.verifyPassword('移쒓뎄鍮꾨?踰덊샇123',a),true);
 assert.equal(await core.verifyPassword('wrong',a),false);
});
test('API key encryption roundtrips and fails for wrong master secret',async()=>{
 const encrypted=await core.encryptSecret('my-api-key','master-one');
 assert.equal(encrypted.includes('my-api-key'),false);
 assert.equal(await core.decryptSecret(encrypted,'master-one'),'my-api-key');
 await assert.rejects(core.decryptSecret(encrypted,'master-two'));
});
test('message validation rejects blank and oversized inputs',()=>{
 assert.throws(()=>core.cleanText('   ',2000)); assert.throws(()=>core.cleanText('a'.repeat(2001),2000));
 assert.equal(core.cleanText(' hi ',2000),'hi');
});
test('AI request sends only last 30 messages, finite output and a fixed free model',async()=>{
 let calls=0;
 const reply=await core.generateReply(Array.from({length:35},(_,i)=>({nickname:'移쒓뎄',role:'human',text:'message-'+i})), 'test-key',async(url,init)=>{
 calls++; assert.match(url,/gemini-3.5-flash-lite:generateContent$/);
 assert.equal(init.headers['x-goog-api-key'],'test-key');
 const body=JSON.parse(init.body); assert.equal(body.contents.length,30);
 assert.match(body.contents[0].parts[0].text,/message-5$/);
 assert.equal(body.generationConfig.maxOutputTokens,1200); assert.equal(body.tools,undefined);
 return Response.json({candidates:[{content:{parts:[{text:'?덈뀞!'}]}}]});
 });
 assert.equal(calls,1); assert.equal(reply,'?덈뀞!');
});
test('quota response does not retry and returns a safe error',async()=>{
 let calls=0; await assert.rejects(core.generateReply([], 'secret-key',async()=>{calls++;return Response.json({error:{message:'secret-key'}},{status:429});}),e=>e.code==='QUOTA'&&!e.message.includes('secret-key'));
 assert.equal(calls,1);
});
test('blocked or empty model output becomes a safe error',async()=>{
 await assert.rejects(core.generateReply([], 'key',async()=>Response.json({candidates:[]})),e=>e.code==='AI_EMPTY');
});

