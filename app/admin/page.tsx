import {env} from "cloudflare:workers";
import Home from "../page";
import {getChatGPTUser,chatGPTSignInPath,chatGPTSignOutPath} from "../chatgpt-auth";
import {isOwnerIdentity} from "../../lib/admin-auth.mjs";
export const dynamic="force-dynamic";
export default async function AdminPage(){
 const user=await getChatGPTUser();
 const allowed=isOwnerIdentity(user?.userId,user?.email,env.OWNER_EMAIL);
 return <Home adminStatus={allowed?"owner":user?"denied":"anonymous"} adminSignInPath={chatGPTSignInPath("/admin")} adminSignOutPath={chatGPTSignOutPath("/admin")}/>;
}
