import { beforeEach, afterEach, test, expect, vi } from "vitest";
import { convexTest } from "convex-test";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { sign, verify } from "../lib/signature";
const modules = import.meta.glob("../convex/**/*.ts");
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
const listing = {
  name: "Drill",
  description: "Cordless",
  category: "Power tools",
  condition: "Good",
};
const paginationOpts = { cursor: null, numItems: 10 };
async function fixture() {
  const t = convexTest(schema, modules);
  const [owner, borrower, other] = ["owner", "borrower", "other"].map(
    (subject) => t.withIdentity({ subject }),
  );
  for (const u of [owner, borrower, other])
    await u.mutation(api.users.register, {});
  const tool = await owner.mutation(api.tools.save, listing);
  const dates = { tool, start: "2099-01-01", end: "2099-01-03" };
  return { t, owner, borrower, other, tool, dates };
}
test("public projection excludes identifiers and private fields", async () => {
  const { t } = await fixture();
  expect(await t.query(api.tools.preview, {})).toEqual([
    { name: "Drill", category: "Power tools" },
  ]);
  await expect(t.query(api.users.me, {})).rejects.toThrow();
  await expect(t.mutation(api.tools.save, listing)).rejects.toThrow();
});
test("identity governs edits, trust and administrator access", async () => {
  const { owner, other, t, tool } = await fixture();
  const { id, admin } = await owner.query(api.users.me, {});
  expect(admin).toBe(false);
  await expect(
    other.mutation(api.tools.save, { ...listing, id: tool }),
  ).rejects.toThrow();
  await expect(
    other.mutation(api.tools.remove, { id: tool }),
  ).rejects.toThrow();
  await expect(
    owner.mutation(api.users.trust, { id, trusted: true }),
  ).rejects.toThrow();
  await expect(
    owner.query(api.loans.list, { view: "all", paginationOpts }),
  ).rejects.toThrow();
  await t.mutation(internal.users.provision, { subject: "other", admin: true });
  await other.mutation(api.users.trust, { id, trusted: true });
  await other.mutation(api.tools.remove, { id: tool });
});
test("self requests and invalid calendar dates fail", async () => {
  const { owner, borrower, dates } = await fixture();
  await expect(owner.mutation(api.loans.request, dates)).rejects.toThrow();
  for (const start of ["2000-01-01", "2099-01-04", "2099-02-30", "invalid"])
    await expect(
      borrower.mutation(api.loans.request, { ...dates, start }),
    ).rejects.toThrow();
});
test("participant isolation, cancellation and terminal state", async () => {
  const { owner, borrower, other, dates } = await fixture();
  const id = await borrower.mutation(api.loans.request, dates);
  expect(
    (await other.query(api.loans.list, { view: "mine", paginationOpts })).page,
  ).toEqual([]);
  await expect(
    other.mutation(api.loans.change, { id, next: "approved" }),
  ).rejects.toThrow();
  await expect(
    owner.mutation(api.loans.change, { id, next: "returned" }),
  ).rejects.toThrow();
  await borrower.mutation(api.loans.change, { id, next: "cancelled" });
  await expect(
    owner.mutation(api.loans.change, { id, next: "approved" }),
  ).rejects.toThrow();
});
test("racing inclusive approvals serialize, protect deletion and allow only lender return", async () => {
  const { t, owner, borrower, other, dates, tool } = await fixture();
  const a = await borrower.mutation(api.loans.request, dates),
    b = await other.mutation(api.loans.request, { ...dates, start: dates.end });
  const results = await Promise.allSettled(
    [a, b].map((id) =>
      owner.mutation(api.loans.change, { id, next: "approved" }),
    ),
  );
  expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const id = results[0].status === "fulfilled" ? a : b;
  await owner.mutation(api.loans.change, {
    id: id === a ? b : a,
    next: "declined",
  });
  await expect(
    owner.mutation(api.tools.remove, { id: tool }),
  ).rejects.toThrow();
  expect(await t.query(api.tools.preview, {})).toHaveLength(0);
  await expect(
    borrower.mutation(api.loans.change, { id, next: "returned" }),
  ).rejects.toThrow();
  await owner.mutation(api.loans.change, { id, next: "returned" });
  expect(await t.query(api.tools.preview, {})).toHaveLength(1);
});
const envelope = () => ({ nonce: crypto.randomUUID(), ts: Date.now() });
test("signature rejects mutation, wrong key, invalid input and expired time", async () => {
  const key = crypto.randomUUID(),
    body = JSON.stringify(envelope()),
    sig = await sign(body, key);
  const bytes = (s: string) => new TextEncoder().encode(s);
  expect(await verify(bytes(body), sig, key)).toEqual(JSON.parse(body));
  await expect(verify(bytes(body + " "), sig, key)).rejects.toThrow();
  await expect(verify(bytes(body), sig, crypto.randomUUID())).rejects.toThrow();
  await expect(verify(bytes(body), "bad", key)).rejects.toThrow();
  vi.setSystemTime(Date.now() + 301000);
  await expect(verify(bytes(body), sig, key)).rejects.toThrow();
});
test("attempt accounting, replay rejection and single notification receipt", async () => {
  const { t, borrower, dates } = await fixture();
  await borrower.mutation(api.loans.request, dates);
  const row = await t.run((c) => c.db.query("outbox").first());
  const id = row!._id;
  await t.mutation(internal.delivery.finish, {
    id,
    attempt: 0,
    failure: "timeout",
  });
  expect((await t.query(internal.delivery.read, { id }))?.attempt).toBe(1);
  const body = { ...envelope(), payload: { kind: "notify" as const, id } };
  await t.mutation(internal.hooks.receive, body);
  await expect(t.mutation(internal.hooks.receive, body)).rejects.toThrow();
  await t.mutation(internal.hooks.receive, { ...body, ...envelope() });
  expect((await t.query(internal.delivery.read, { id }))?.done).toBe(true);
  expect(
    (await t.run((c) => c.db.query("events").take(10))).filter(
      (x) => x.recipient,
    ),
  ).toHaveLength(1);
});
test("concurrent claims, lease recovery, stale claimant and duplicate reminder", async () => {
  const { t, owner, borrower, dates } = await fixture();
  const loan = await borrower.mutation(api.loans.request, dates);
  await owner.mutation(api.loans.change, { id: loan, next: "approved" });
  vi.setSystemTime(new Date("2099-01-04T12:00Z"));
  const claim = async () => {
    const result = await t.mutation(internal.hooks.receive, {
      ...envelope(),
      payload: { kind: "claim" },
    });
    return result.jobs ?? [];
  };
  const jobs = (await Promise.all([claim(), claim()])).flat();
  expect(jobs).toHaveLength(1);
  vi.setSystemTime(Date.now() + 601000);
  const [retry] = await claim();
  const sent = ({ id, token }: typeof retry) =>
    t.mutation(internal.hooks.receive, {
      ...envelope(),
      payload: { kind: "sent", id, token },
    });
  await expect(sent(jobs[0])).rejects.toThrow();
  await sent(retry);
  await sent(retry);
  expect(await claim()).toEqual([]);
  expect(await t.run((c) => c.db.query("reminders").take(5))).toHaveLength(1);
});
test("outbox retries with exponential delays and stops after five failures", async () => {
  const { t, borrower, dates } = await fixture();
  await borrower.mutation(api.loans.request, dates);
  const id = (await t.run((c) => c.db.query("outbox").first()))!._id;
  for (let attempt = 0; attempt < 5; attempt++) {
    const before = Date.now();
    await t.mutation(internal.delivery.finish, {
      id,
      attempt,
      failure: "timeout",
    });
    const jobs = await t.run((c) =>
      c.db.system.query("_scheduled_functions").take(10),
    );
    expect(jobs.length).toBe(Math.min(5, attempt + 2));
    if (attempt < 4)
      expect(
        Math.abs(jobs.at(-1)!.scheduledTime - before - 30000 * 2 ** attempt),
      ).toBeLessThan(20);
  }
  expect(
    (await t.run((c) => c.db.query("events").order("desc").first()))?.message,
  ).toContain("final attempt");
});
test("per-borrower limit bounds automation work", async () => {
  const { borrower, dates } = await fixture();
  for (let i = 0; i < 10; i++)
    await borrower.mutation(api.loans.request, dates);
  await expect(borrower.mutation(api.loans.request, dates)).rejects.toThrow(
    /wait/,
  );
});
test("missing configuration fails closed once and records the event ID", async () => {
  const { t, borrower, dates } = await fixture();
  await borrower.mutation(api.loans.request, dates);
  const id = (await t.run((c) => c.db.query("outbox").first()))!._id;
  vi.stubEnv("NOTIFY_URL", undefined);
  try {
    await t.action(internal.delivery.send, { id });
    await t.action(internal.delivery.send, { id });
  } finally {
    vi.unstubAllEnvs();
  }
  expect(await t.query(internal.delivery.read, { id })).toMatchObject({
    blocked: true,
    done: false,
    attempt: 1,
  });
  expect(
    (await t.run((c) => c.db.query("failures").take(2))).map((f) => f.event),
  ).toEqual([id]);
});
test("trust badge is reversible, operator cannot self-endorse and revocation is enforced", async () => {
  const { t, owner, other } = await fixture();
  const { id } = await owner.query(api.users.me, {});
  const op = await other.query(api.users.me, {});
  await t.mutation(internal.users.provision, { subject: "other", admin: true });
  await expect(
    other.mutation(api.users.trust, { id: op.id, trusted: true }),
  ).rejects.toThrow();
  for (const trusted of [true, false]) {
    await other.mutation(api.users.trust, { id, trusted });
    expect(
      (await owner.query(api.tools.browse, { paginationOpts, mine: false }))
        .page[0].trusted,
    ).toBe(trusted);
  }
  await t.mutation(internal.users.provision, {
    subject: "other",
    admin: false,
  });
  await expect(
    other.query(api.users.list, { paginationOpts }),
  ).rejects.toThrow();
});
test("only a borrower can cancel and only a lender can decline", async () => {
  const { owner, other, borrower, dates } = await fixture();
  const id = await borrower.mutation(api.loans.request, dates);
  for (const u of [owner, other])
    await expect(
      u.mutation(api.loans.change, { id, next: "cancelled" }),
    ).rejects.toThrow();
  await expect(
    borrower.mutation(api.loans.change, { id, next: "declined" }),
  ).rejects.toThrow();
  await owner.mutation(api.loans.change, { id, next: "declined" });
  await expect(
    borrower.mutation(api.loans.change, { id, next: "cancelled" }),
  ).rejects.toThrow();
});
test("multiple non-overlapping approvals keep the tool reserved through the last return", async () => {
  const { owner, borrower, dates, t } = await fixture();
  const a = await borrower.mutation(api.loans.request, dates);
  const b = await borrower.mutation(api.loans.request, {
    ...dates,
    start: "2099-01-04",
    end: "2099-01-05",
  });
  for (const id of [a, b])
    await owner.mutation(api.loans.change, { id, next: "approved" });
  await owner.mutation(api.loans.change, { id: a, next: "returned" });
  expect(await t.query(api.tools.preview, {})).toHaveLength(0);
  await owner.mutation(api.loans.change, { id: b, next: "returned" });
  expect(await t.query(api.tools.preview, {})).toHaveLength(1);
});
test("client-supplied privileges, owner overrides and oversized pages are rejected", async () => {
  const { t, other, owner, tool } = await fixture();
  const { id } = await owner.query(api.users.me, {});
  const forged = { admin: true, trusted: true };
  // @ts-expect-error Deliberately send an invalid wire payload to check server-side rejection.
  await expect(other.mutation(api.users.register, forged)).rejects.toThrow();
  const forgedTool = { ...listing, owner: id };
  await expect(other.mutation(api.tools.save, forgedTool)).rejects.toThrow();
  await expect(
    other.query(api.tools.browse, {
      mine: false,
      paginationOpts: { cursor: null, numItems: 1000 },
    }),
  ).rejects.toThrow();
  await expect(
    t.query(api.loans.list, { paginationOpts, view: "incoming" }),
  ).rejects.toThrow();
  expect((await other.query(api.users.me, {})).admin).toBe(false);
  await owner.mutation(api.tools.remove, { id: tool });
});
test("admins can inspect history but cannot approve or remove another lender's reserved tool", async () => {
  const { owner, borrower, other, t, dates, tool } = await fixture();
  await t.mutation(internal.users.provision, { subject: "other", admin: true });
  const id = await borrower.mutation(api.loans.request, dates);
  await expect(
    other.mutation(api.loans.change, { id, next: "approved" }),
  ).rejects.toThrow();
  await expect(
    other.mutation(api.tools.remove, { id: tool }),
  ).rejects.toThrow();
  await owner.mutation(api.loans.change, { id, next: "approved" });
  await expect(
    other.mutation(api.tools.remove, { id: tool }),
  ).rejects.toThrow();
  await expect(
    other.mutation(api.loans.change, { id, next: "returned" }),
  ).rejects.toThrow();
  const loans = await other.query(api.loans.list, {
    paginationOpts,
    view: "all",
  });
  expect(loans.page[0].history.map((e) => e.message)).toEqual([
    "approved",
    "Request created",
  ]);
});
test("overdue reminder receipts cannot be issued after the loan is returned", async () => {
  const { owner, borrower, t, dates } = await fixture();
  const id = await borrower.mutation(api.loans.request, dates);
  await owner.mutation(api.loans.change, { id, next: "approved" });
  const claim = () =>
    t.mutation(internal.hooks.receive, {
      ...envelope(),
      payload: { kind: "claim" },
    });
  vi.setSystemTime(new Date("2099-01-03T23:59:59Z"));
  expect((await claim()).jobs).toEqual([]);
  vi.setSystemTime(new Date("2099-01-04T00:00:00Z"));
  const job = (await claim()).jobs![0];
  await owner.mutation(api.loans.change, { id, next: "returned" });
  await expect(
    t.mutation(internal.hooks.receive, {
      ...envelope(),
      payload: { kind: "sent", id: job.id, token: job.token },
    }),
  ).rejects.toThrow();
});
