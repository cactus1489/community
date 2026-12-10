/** Merge confirmed messages without allowing a slower poll to remove newer acknowledgements. */
export function mergeMessages(current,incoming){
 const byId=new Map(current.map(m=>[m.id,m]));
 for(const message of incoming)byId.set(message.id,message);
 return [...byId.values()].sort((a,b)=>a.id-b.id).slice(-500);
}
/** The server echoes client_id, so a saved message replaces its local optimistic bubble. */
export function visibleMessages(confirmed,outbox){
 const saved=new Set(confirmed.map(m=>m.client_id));
 return [...confirmed,...outbox.filter(m=>!saved.has(m.client_id))];
}
