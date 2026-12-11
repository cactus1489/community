import {digest,equal,ChatError} from './chat-core.mjs';
/** Used only as a migration fallback before the owner has linked a site-scoped ID. */
export function isOwnerIdentity(userId,email,expectedEmail){
 return Boolean(typeof userId==='string'&&userId.trim()&&typeof email==='string'&&typeof expectedEmail==='string'&&expectedEmail.trim()&&email.trim().toLowerCase()===expectedEmail.trim().toLowerCase());
}
export async function isOwnerUser(env,userId,email){
 if(typeof userId!=='string'||!userId.trim())return false;
 const linked=await env.DB.prepare('SELECT user_id FROM admin_identity WHERE singleton=1').first();
 if(linked)return equal(userId.trim(),linked.user_id);
 return isOwnerIdentity(userId,email,env.OWNER_EMAIL);
}
export async function linkOwnerIdentity(request,env){
 const token=request.headers.get('authorization')?.replace(/^Bearer /,'');
 if(!token||!env.OWNER_SETUP_TOKEN||!equal(await digest(token),await digest(env.OWNER_SETUP_TOKEN)))throw new ChatError('본인 전용 복구 링크가 필요해요.',403);
 const userId=request.headers.get('oai-authenticated-user-id')?.trim();
 if(!userId||userId.length>256)throw new ChatError('먼저 ChatGPT에 로그인한 뒤 복구 링크를 다시 열어 주세요.',401);
 await env.DB.prepare('INSERT OR IGNORE INTO admin_identity(singleton,user_id,linked_at) VALUES (1,?,?)').bind(userId,Date.now()).run();
 const linked=await env.DB.prepare('SELECT user_id FROM admin_identity WHERE singleton=1').first();
 if(!equal(userId,linked.user_id))throw new ChatError('이미 다른 관리자 계정에 연결되어 있어요. 연결한 계정으로 로그인해 주세요.',409);
 return {linked:true};
}
