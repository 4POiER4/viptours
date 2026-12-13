import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

const worker = {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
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
    const url=new URL(request.url);
    const enabled=env.VIPTOURS_INDEXING==="yes"&&env.VIPTOURS_LOCAL_PREVIEW!=="1"&&url.origin==="https://viptours.by";
    if(url.pathname==="/robots.txt")return new Response(enabled?
      "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /agents/\nDisallow: /orders/\nDisallow: /request-status/\nDisallow: /api/\nDisallow: /selections/\nSitemap: https://viptours.by/sitemap.xml\n":
      "User-agent: *\nDisallow: /\n",{headers:{"Content-Type":"text/plain; charset=utf-8"}});
    const result=await runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
    const response=new Response(result.body,result);
    const publicPage=/^\/(?:about|contacts|reviews|promotions|agents|visas|translations|custom-travel|flights|hotels|(?:info|tours|bus-tours|excursions)(?:\/[a-z0-9-]+)?)?$/.test(url.pathname);
    if(enabled&&publicPage&&!url.search&&response.ok) response.headers.delete("X-Robots-Tag");
    else response.headers.set("X-Robots-Tag","noindex, nofollow");
    if(!publicPage||url.search||request.headers.has("cookie"))response.headers.set("Cache-Control","private, no-store");
    return response;
  },
};

export default worker;
