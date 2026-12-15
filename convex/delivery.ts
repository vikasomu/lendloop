import {
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { sign } from "../lib/signature";
const args = { id: v.id("outbox") };
export const read = internalQuery({ args, handler: (c, a) => c.db.get(a.id) });
export const send = internalAction({
  args,
  handler: async (c, { id }): Promise<void> => {
    const item = await c.runQuery(internal.delivery.read, { id });
    if (!item || item.done || item.blocked || item.attempt >= 5) return;
    let failure = "configuration";
    try {
      const url = new URL(process.env.NOTIFY_URL!);
      if (
        url.protocol !== "https:" &&
        !(
          url.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(url.hostname)
        )
      )
        throw Error();
      const body = JSON.stringify({
        ts: Date.now(),
        nonce: crypto.randomUUID(),
        id,
        status: item.status,
      });
      const signature = await sign(body, process.env.OUTBOUND_SECRET);
      failure = "network";
      const res = await fetch(url, {
        method: "POST",
        body,
        headers: {
          "content-type": "application/json",
          "x-signature": signature,
        },
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      failure = res.ok ? "missing receipt" : "HTTP " + res.status;
    } catch {}
    await c.runMutation(internal.delivery.finish, {
      id,
      attempt: item.attempt,
      failure,
    });
  },
});
export const finish = internalMutation({
  args: { ...args, attempt: v.number(), failure: v.string() },
  handler: async (c, { id, attempt, failure }) => {
    const row = await c.db.get(id);
    if (
      !row ||
      row.done ||
      row.blocked ||
      attempt >= 5 ||
      attempt !== row.attempt
    )
      return;
    const blocked = failure === "configuration";
    await c.db.patch(id, { attempt: attempt + 1, blocked });
    await c.db.insert("failures", {
      kind: "failure",
      workflow: "LendLoop notifications",
      execution: "dispatch",
      event: id,
      retry: String(attempt + 1),
      category: failure,
    });
    await c.db.insert("events", {
      loan: row.loan,
      message: blocked
        ? "Notification not sent · automation is not configured"
        : "Notification failed (" +
          failure +
          ") · " +
          (attempt === 4 ? "final attempt" : "retry " + (attempt + 1)),
    });
    if (!blocked && attempt < 4)
      await c.scheduler.runAfter(30000 * 2 ** attempt, internal.delivery.send, {
        id,
      });
  },
});
