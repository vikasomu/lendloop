import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { member, ensure } from "./access";
import { fields } from "./schema";
import { categories, conditions } from "../lib/options";
export const preview = query({
  args: {},
  handler: async (c) =>
    (
      await c.db
        .query("tools")
        .withIndex("stock", (q) => q.eq("available", true))
        .order("desc")
        .take(12)
    ).map(({ name, category }) => ({ name, category })),
});
export const browse = query({
  args: {
    paginationOpts: paginationOptsValidator,
    mine: v.boolean(),
    available: v.optional(v.boolean()),
    category: v.optional(v.string()),
  },
  handler: async (c, a) => {
    ensure(
      a.paginationOpts.numItems > 0 && a.paginationOpts.numItems <= 50,
      "Invalid page size",
    );
    const u = await member(c),
      t = c.db.query("tools"),
      cat = a.category,
      stock = a.available;
    const base = a.mine
      ? t.withIndex("owner", (q) => q.eq("owner", u._id))
      : stock !== undefined
        ? t.withIndex("stock", (q) =>
            cat
              ? q.eq("available", stock).eq("category", cat)
              : q.eq("available", stock),
          )
        : cat
          ? t.withIndex("category", (q) => q.eq("category", cat))
          : t;
    const p = await base.order("desc").paginate(a.paginationOpts);
    return {
      ...p,
      page: await Promise.all(
        p.page.map(async ({ _id, owner, ...item }) => ({
          ...item,
          _id,
          mine: owner === u._id,
          trusted: (await c.db.get(owner))?.trusted,
        })),
      ),
    };
  },
});
export const save = mutation({
  args: { id: v.optional(v.id("tools")), ...fields },
  handler: async (c, { id, name, description, ...rest }) => {
    const u = await member(c);
    name = name.trim();
    description = description.trim();
    ensure(
      name &&
        name.length <= 64 &&
        description &&
        description.length <= 320 &&
        categories.includes(rest.category) &&
        conditions.includes(rest.condition),
      "Check listing fields",
    );
    const data = { name, description, ...rest };
    if (!id) {
      const recent = await c.db
        .query("tools")
        .withIndex("owner", (q) =>
          q.eq("owner", u._id).gt("_creationTime", Date.now() - 60000),
        )
        .take(10);
      ensure(recent.length < 10, "Please wait before adding more tools");
      return c.db.insert("tools", { ...data, owner: u._id, available: true });
    }
    ensure((await c.db.get(id))?.owner === u._id);
    await c.db.patch(id, data);
    return id;
  },
});
export const remove = mutation({
  args: { id: v.id("tools") },
  handler: async (c, { id }) => {
    const u = await member(c),
      t = await c.db.get(id);
    ensure(t && (u.admin || t.owner === u._id));
    for (const s of ["approved", "pending"] as const)
      ensure(
        !(await c.db
          .query("loans")
          .withIndex("calendar", (q) => q.eq("tool", id).eq("status", s))
          .first()),
        "Resolve outstanding requests first",
      );
    await c.db.delete(id);
    await c.db.insert("audit", { actor: u._id, target: id, action: "removed" });
  },
});
