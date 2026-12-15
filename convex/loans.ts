import { query, mutation, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { paginationOptsValidator } from "convex/server";
import { v, type Infer } from "convex/values";
import { member, ensure, today } from "./access";
import { status } from "./schema";
async function record(
  c: MutationCtx,
  loan: Id<"loans">,
  recipient: Id<"users">,
  state: Infer<typeof status>,
) {
  await c.db.insert("events", {
    loan,
    message: state === "pending" ? "Request created" : state,
  });
  const id = await c.db.insert("outbox", {
    loan,
    recipient,
    status: state,
    attempt: 0,
    done: false,
  });
  await c.scheduler.runAfter(0, internal.delivery.send, { id });
}
function valid(s: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  );
}
export const request = mutation({
  args: { tool: v.id("tools"), start: v.string(), end: v.string() },
  handler: async (c, a) => {
    const u = await member(c),
      t = await c.db.get(a.tool);
    ensure(t && t.owner !== u._id);
    ensure(
      valid(a.start) && valid(a.end) && a.start >= today() && a.end >= a.start,
      "Choose valid dates starting today or later (UTC)",
    );
    const recent = await c.db
      .query("loans")
      .withIndex("borrower", (q) =>
        q.eq("borrower", u._id).gt("_creationTime", Date.now() - 60000),
      )
      .take(10);
    ensure(
      recent.length < 10,
      "Please wait a minute before requesting another tool",
    );
    const loan = await c.db.insert("loans", {
      ...a,
      name: t.name,
      lender: t.owner,
      borrower: u._id,
      status: "pending",
    });
    await record(c, loan, t.owner, "pending");
    return loan;
  },
});
export const change = mutation({
  args: { id: v.id("loans"), next: status },
  handler: async (c, { id, next }) => {
    const u = await member(c),
      l = await c.db.get(id);
    ensure(l);
    const cancel = next === "cancelled";
    ensure(cancel ? l.borrower === u._id : l.lender === u._id);
    ensure(
      next === "returned"
        ? l.status === "approved"
        : l.status === "pending" && next !== "pending",
      "Invalid transition",
    );
    if (next === "approved") {
      ensure(l.start >= today(), "Start date has passed");
      // Reading the indexed range inside this mutation also protects against concurrent inserts.
      const conflict = await c.db
        .query("loans")
        .withIndex("calendar", (q) =>
          q.eq("tool", l.tool).eq("status", "approved").gte("end", l.start),
        )
        .filter((q) => q.lte(q.field("start"), l.end))
        .first();
      ensure(!conflict, "Dates overlap another approved booking");
      await c.db.patch(l.tool, { available: false });
    }
    await c.db.patch(id, { status: next });
    if (
      next === "returned" &&
      !(await c.db
        .query("loans")
        .withIndex("calendar", (q) =>
          q.eq("tool", l.tool).eq("status", "approved"),
        )
        .first())
    )
      await c.db.patch(l.tool, { available: true });
    await record(c, id, cancel ? l.lender : l.borrower, next);
  },
});
// Older deployments retried missing configuration on every transition.
// Keep the latest warning and preserve the underlying events for auditing.
function timeline(events: Doc<"events">[]) {
  const prefix = "Notification failed (configuration)";
  const latest = events.findIndex((e) => e.message.startsWith(prefix));
  return events
    .filter((e, i) => i === latest || !e.message.startsWith(prefix))
    .slice(0, 10)
    .map((e) => ({ time: e._creationTime, message: e.message }));
}
export const list = query({
  args: {
    paginationOpts: paginationOptsValidator,
    view: v.union(v.literal("incoming"), v.literal("mine"), v.literal("all")),
  },
  handler: async (c, a) => {
    ensure(
      a.paginationOpts.numItems > 0 && a.paginationOpts.numItems <= 50,
      "Invalid page size",
    );
    const u = await member(c, a.view === "all"),
      base = c.db.query("loans");
    const p = await (
      a.view === "all"
        ? base
        : a.view === "mine"
          ? base.withIndex("borrower", (q) => q.eq("borrower", u._id))
          : base.withIndex("lender", (q) => q.eq("lender", u._id))
    )
      .order("desc")
      .paginate(a.paginationOpts);
    return {
      ...p,
      page: await Promise.all(
        p.page.map(async (l) => ({
          _id: l._id,
          name: l.name,
          start: l.start,
          end: l.end,
          status: l.status,
          history: timeline(
            await c.db
              .query("events")
              .withIndex("loan", (q) => q.eq("loan", l._id))
              .order("desc")
              .take(30),
          ),
        })),
      ),
    };
  },
});
