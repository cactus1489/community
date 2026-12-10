import { env } from "cloudflare:workers";
import { handleChat } from "../../../lib/chat-service.mjs";
export const dynamic = "force-dynamic";
async function route(request: Request, context: {params: Promise<{path: string[]}>}) {
 const {path} = await context.params;
 return handleChat(request, env, path.join("/"));
}
export { route as GET, route as POST };
