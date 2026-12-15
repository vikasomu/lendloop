import { mutation, internalMutation, query } from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { identity, member, ensure } from "./access";
export const register = mutation({
  args: {},
  handler: async (c) => {
    const subject = await identity(c);
    if (
      !(await c.db
        .query("users")
        .withIndex("subject", (q) => q.eq("subject", subject))
        .unique())
    )
      await c.db.insert("users", { subject, admin: false, trusted: false });
  },
});
export const me = query({
  args: {},
  handler: async (c) => {
    const u = await member(c);
    return { id: u._id, admin: u.admin };
  },
});
export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (c, a) => {
    ensure(
      a.paginationOpts.numItems > 0 && a.paginationOpts.numItems <= 50,
      "Invalid page size",
    );
    await member(c, true);
    const p = await c.db.query("users").paginate(a.paginationOpts);
    return {
      ...p,
      page: await Promise.all(
        p.page.map(async ({ _id, trusted }) => ({
          _id,
          trusted,
          listings: (
            await c.db
              .query("tools")
              .withIndex("owner", (q) => q.eq("owner", _id))
              .take(3)
          ).map((t) => t.name),
        })),
      ),
    };
  },
});
export const trust = mutation({
  args: { id: v.id("users"), trusted: v.boolean() },
  handler: async (c, a) => {
    const u = await member(c, true);
    ensure(u._id !== a.id);
    await c.db.patch(a.id, { trusted: a.trusted });
    await c.db.insert("audit", {
      actor: u._id,
      target: a.id,
      action: "trusted=" + a.trusted,
    });
  },
});
export const provision = internalMutation({
  args: { subject: v.string(), admin: v.boolean() },
  handler: async (c, a) => {
    const u = await c.db
      .query("users")
      .withIndex("subject", (q) => q.eq("subject", a.subject))
      .unique();
    ensure(u);
    await c.db.patch(u._id, { admin: a.admin });
    await c.db.insert("audit", {
      actor: "deployment operator",
      target: u._id,
      action: "operator assigned admin=" + a.admin,
    });
  },
});
