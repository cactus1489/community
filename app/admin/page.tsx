import {env} from "cloudflare:workers";
import Home from "../page";
import {getChatGPTUser,chatGPTSignInPath,chatGPTSignOutPath} from "../chatgpt-auth";
import {isOwnerUser} from "../../lib/admin-auth.mjs";
export const dynamic="force-dynamic";
export default async function AdminPage(){
 const user=await getChatGPTUser();
 const allowed=await isOwnerUser(env,user?.userId,user?.email);
 return <Home adminStatus={allowed?"owner":user?"denied":"anonymous"} adminSignInPath={chatGPTSignInPath("/admin")} adminSignOutPath={chatGPTSignOutPath("/admin")}/>;
}
