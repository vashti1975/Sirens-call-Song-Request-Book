import {communityAuth} from "../lib/community-auth";
import {withReadCache} from "../lib/read-cache";
import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

const worker = {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const auth = env as unknown as {SONGBOOK_AUTH_MODE?:string;SONGBOOK_OWNER_KEY?:string};
    if(!import.meta.env.DEV && auth.SONGBOOK_AUTH_MODE !== 'sites'){
      const verified=await communityAuth(request,auth.SONGBOOK_OWNER_KEY);
      if(verified instanceof Response)return verified;
      request=verified;
    }
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    const start=Date.now();
    const handle=()=>runWithConnectorBinding(binding,()=>handler.fetch(request,env,ctx));
    const result=request.method==='GET'?withReadCache(handle):handle();
    return Promise.resolve(result).then(response=>{
      if(response.status>=500||Date.now()-start>1500)console.warn(JSON.stringify({event:'songbook-request',path:new URL(request.url).pathname,status:response.status,durationMs:Date.now()-start}));
      return response;
    });
  },
};

export default worker;
