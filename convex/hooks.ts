import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { ensure, today } from "./access";
export const receive = internalMutation({
  args: {
    nonce: v.string(),
    ts: v.number(),
    payload: v.union(
      v.object({ kind: v.literal("notify"), id: v.id("outbox") }),
      v.object({ kind: v.literal("claim") }),
      v.object({
        kind: v.literal("sent"),
        id: v.id("reminders"),
        token: v.string(),
      }),
      v.object({
        kind: v.literal("failure"),
        workflow: v.string(),
        execution: v.string(),
        retry: v.string(),
        event: v.string(),
        category: v.string(),
      }),
    ),
  },
  handler: async (c, { nonce, ts, payload: p }) => {
    const now = Date.now();
    ensure(Math.abs(now - ts) <= 300000);
    ensure(
      !(await c.db
        .query("receipts")
        .withIndex("nonce", (q) => q.eq("nonce", nonce))
        .first()),
      "Replay",
    );
    ensure(
      (
        await c.db
          .query("receipts")
          .withIndex("expires", (q) => q.gt("expires", now + 540000))
          .take(120)
      ).length < 120,
      "Rate limited",
    );
    await c.db.insert("receipts", { nonce, expires: now + 600000 });
    for (const old of await c.db
      .query("receipts")
      .withIndex("expires", (q) => q.lt("expires", now))
      .take(5))
      await c.db.delete(old._id);
    if (p.kind === "failure") {
      ensure(
        [p.workflow, p.execution, p.retry, p.event, p.category].every((s) =>
          /^[\w -]{0,80}$/.test(s),
        ),
      );
      await c.db.insert("failures", p);
      return { ok: true };
    }
    if (p.kind === "notify") {
      const row = await c.db.get(p.id);
      ensure(row);
      if (!row.done) {
        await c.db.patch(p.id, { done: true, blocked: false });
        await c.db.insert("events", {
          loan: row.loan,
          recipient: row.recipient,
          message:
            (["pending", "cancelled"].includes(row.status)
              ? "Lender"
              : "Borrower") +
            " notified · " +
            row.status,
        });
      }
      return { ok: true };
    }
    if (p.kind === "sent") {
      const row = await c.db.get(p.id);
      ensure(row && row.token === p.token);
      if (!row.done) {
        const l = await c.db.get(row.loan);
        ensure(
          l?.status === "approved" &&
            row.until > now &&
            row.key === row.loan + ":" + today(),
        );
        await c.db.patch(row._id, { done: true });
        await c.db.insert("events", {
          loan: row.loan,
          recipient: l.borrower,
          message: "Overdue reminder sent",
        });
      }
      return { ok: true };
    }
    const day = today(),
      jobs = [];
    const cursor = await c.db.query("batches").first();
    const page = await c.db
      .query("loans")
      .withIndex("due", (q) => q.eq("status", "approved").lt("end", day))
      .paginate({
        cursor: cursor?.day === day ? cursor.cursor : null,
        numItems: 50,
      });
    const progress = { day, cursor: page.isDone ? null : page.continueCursor };
    if (cursor) await c.db.patch(cursor._id, progress);
    else await c.db.insert("batches", progress);
    for (const loan of page.page) {
      const key = loan._id + ":" + day;
      const old = await c.db
        .query("reminders")
        .withIndex("key", (q) => q.eq("key", key))
        .unique();
      if (old && (old.done || old.until > now)) continue;
      const data = {
        loan: loan._id,
        key,
        until: now + 600000,
        token: nonce,
        done: false,
      };
      const id = old ? old._id : await c.db.insert("reminders", data);
      if (old) {
        await c.db.patch(id, data);
        await c.db.insert("events", {
          loan: loan._id,
          message: "Reminder lease expired · retry",
        });
      }
      jobs.push({ id, key, token: nonce });
    }
    return { jobs };
  },
});
