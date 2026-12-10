import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeMessages,visibleMessages} from '../lib/chat-client.mjs';
test('stale polls never remove an acknowledged outgoing message',()=>{
 const one={id:1,client_id:'first',text:'처음'},two={id:2,client_id:'second',text:'다음'};
 assert.deepEqual(mergeMessages([one,two],[one]).map(m=>m.id),[1,2]);
});
test('pending messages reconcile by client ID with no duplicated bubble',()=>{
 const pending={id:-1,client_id:'same',text:'보냈어',status:'sending'};
 const saved={id:5,client_id:'same',text:'보냈어'};
 assert.equal(visibleMessages([],[pending]).length,1);
 const messages=visibleMessages([saved],[pending]);assert.equal(messages.length,1);assert.equal(messages[0].id,5);
});
test('failed message retains its text and identity for a safe retry',()=>{
 const failed={id:-1,client_id:'retry-id',text:'사라지면 안 되는 말',status:'failed'};
 const messages=visibleMessages([],[failed]);assert.equal(messages[0].text,failed.text);assert.equal(messages[0].client_id,'retry-id');assert.equal(messages[0].status,'failed');
});
test('message merge is ordered, idempotent and bounded to 500',()=>{
 const all=Array.from({length:502},(_,i)=>({id:i+1,client_id:'id-'+i}));
 const merged=mergeMessages(all.slice(0,501),all.slice(499));
 assert.equal(merged.length,500);assert.equal(merged[0].id,3);assert.equal(merged.at(-1).id,502);
});
