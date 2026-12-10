import handler from "vinext/server/fetch-handler";
import {handleChat} from "../lib/chat-service.mjs";
export default {
 fetch(request: Request, env: Cloudflare.Env, execution: ExecutionContext) {
  const url=new URL(request.url);
  if(url.pathname.startsWith("/api/"))return handleChat(request,env,url.pathname.slice(5),execution);
  return handler.fetch(request,env,execution);
 }
};
