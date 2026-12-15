import { ConvexError } from "convex/values";
import type { QueryCtx } from "./_generated/server";
export function ensure(ok: unknown, msg = "Access denied"): asserts ok {
  if (!ok) throw new ConvexError(msg);
}
export async function identity(c: QueryCtx) {
  const id = await c.auth.getUserIdentity();
  ensure(id);
  return id.subject;
}
export async function member(c: QueryCtx, admin = false) {
  const sub = await identity(c);
  const u = await c.db
    .query("users")
    .withIndex("subject", (q) => q.eq("subject", sub))
    .unique();
  ensure(u && (!admin || u.admin));
  return u;
}
export const today = () => new Date().toISOString().slice(0, 10);
