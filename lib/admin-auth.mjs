/** Identity headers are provided and verified by Sites dispatch, never by a browser form. */
export function isOwnerIdentity(userId,email,expectedEmail){
 return Boolean(typeof userId==='string'&&userId.trim()&&typeof email==='string'&&typeof expectedEmail==='string'&&expectedEmail.trim()&&email.trim().toLowerCase()===expectedEmail.trim().toLowerCase());
}
