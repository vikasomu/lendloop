import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
export const status = v.union(
  ...(
    ["pending", "approved", "returned", "cancelled", "declined"] as const
  ).map((s) => v.literal(s)),
);
export const fields = {
  name: v.string(),
  category: v.string(),
  condition: v.string(),
  description: v.string(),
};
export default defineSchema({
  users: defineTable({
    subject: v.string(),
    admin: v.boolean(),
    trusted: v.boolean(),
  }).index("subject", ["subject"]),
  tools: defineTable({
    ...fields,
    owner: v.id("users"),
    available: v.boolean(),
  })
    .index("owner", ["owner"])
    .index("stock", ["available", "category"])
    .index("category", ["category"]),
  loans: defineTable({
    tool: v.id("tools"),
    name: v.string(),
    lender: v.id("users"),
    borrower: v.id("users"),
    start: v.string(),
    end: v.string(),
    status,
  })
    .index("lender", ["lender"])
    .index("borrower", ["borrower"])
    .index("calendar", ["tool", "status", "end"])
    .index("due", ["status", "end"]),
  events: defineTable({
    loan: v.id("loans"),
    message: v.string(),
    recipient: v.optional(v.id("users")),
  }).index("loan", ["loan"]),
  outbox: defineTable({
    loan: v.id("loans"),
    recipient: v.id("users"),
    status,
    attempt: v.number(),
    blocked: v.optional(v.boolean()),
    done: v.boolean(),
  }),
  reminders: defineTable({
    key: v.string(),
    loan: v.id("loans"),
    until: v.number(),
    token: v.string(),
    done: v.boolean(),
  }).index("key", ["key"]),
  receipts: defineTable({ nonce: v.string(), expires: v.number() })
    .index("nonce", ["nonce"])
    .index("expires", ["expires"]),
  batches: defineTable({
    day: v.string(),
    cursor: v.union(v.null(), v.string()),
  }),
  failures: defineTable({
    kind: v.literal("failure"),
    workflow: v.string(),
    execution: v.string(),
    retry: v.string(),
    event: v.string(),
    category: v.string(),
  }),
  audit: defineTable({
    actor: v.union(v.id("users"), v.literal("deployment operator")),
    action: v.string(),
    target: v.string(),
  }),
});
