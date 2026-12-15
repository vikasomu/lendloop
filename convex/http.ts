import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { verify } from "../lib/signature";
const http = httpRouter();
http.route({
  path: "/automation",
  method: "POST",
  handler: httpAction(async (c, r) => {
    try {
      if (Number(r.headers.get("content-length")) > 4096 || !r.body)
        throw Error();
      const reader = r.body.getReader(),
        buffer = new Uint8Array(4096);
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer.set(value, size);
        size += value.length;
      }
      const data = await verify(
        buffer.slice(0, size),
        r.headers.get("x-signature") ?? "",
        process.env.INBOUND_SECRET,
      );
      return Response.json(await c.runMutation(internal.hooks.receive, data), {
        headers: { "cache-control": "no-store" },
      });
    } catch {
      return new Response("Rejected", { status: 403 });
    }
  }),
});
export default http;
