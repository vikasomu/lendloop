// Destructive only to the disposable listings this run creates. Never target cloud.
import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { strict as assert } from "node:assert";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
process.loadEnvFile(".env.local");
process.loadEnvFile(".env.automation");
const env = process.env;
if (
  !env.CONVEX_DEPLOYMENT?.startsWith("anonymous:") ||
  env.NEXT_PUBLIC_CONVEX_URL !== "http://127.0.0.1:3210" ||
  env.CONVEX_DEPLOY_KEY ||
  env.CONVEX_SELF_HOSTED_URL ||
  env.CALLBACK_URL !== "http://host.docker.internal:3211/automation"
)
  throw Error(
    "Use an isolated anonymous local Convex deployment and local Docker only",
  );
const cli = (...args) =>
  execFileSync("node_modules/.bin/convex", args, {
    encoding: "utf8",
    stdio: "pipe",
    timeout: 30000,
  }).trim();
const query = (expr) => JSON.parse(cli("run", "--inline-query", expr));
const call = (subject, fn, args = {}) =>
  JSON.parse(
    cli(
      "run",
      "--identity",
      JSON.stringify({ subject }),
      fn,
      JSON.stringify(args),
    ) || "null",
  );
const run = randomUUID(),
  owner = "test-owner-" + run,
  borrower = "test-borrower-" + run;
const today = new Date().toISOString().slice(0, 10);
const url = "http://127.0.0.1:5678/webhook/lendloop";
const endpoint = "http://127.0.0.1:3211/automation";
const mac = (body, key) => createHmac("sha256", key).update(body).digest("hex");
async function post(target, body, signature) {
  const r = await fetch(target, {
    method: "POST",
    headers: { "content-type": "application/json", "x-signature": signature },
    body,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  await r.arrayBuffer();
  return r.status;
}
async function waitFor(check) {
  for (let i = 0; i < 12; i++) {
    if (check()) return;
    await delay(500);
  }
  throw Error("Timed out waiting for local workflow receipt");
}
for (const actor of [owner, borrower]) call(actor, "users:register");
const makeTool = (name) =>
  call(owner, "tools:save", {
    name,
    category: "Garden",
    description: "Local automation fixture",
    condition: "Good",
  });
const tool = makeTool("Workflow check " + run);
const loan = call(borrower, "loans:request", {
  tool,
  start: today,
  end: today,
});
const outbox = () =>
  query(
    '(await ctx.db.query("outbox").order("desc").take(30)).filter(x=>x.loan==="' +
      loan +
      '")',
  );
const messages = (id) =>
  query(
    '(await ctx.db.query("events").withIndex("loan",q=>q.eq("loan","' +
      id +
      '")).take(30)).map(x=>x.message)',
  );
await waitFor(() => outbox().some((x) => x.done));
const { _id: id } = outbox()[0];
const envelope = (ts = Date.now()) =>
  JSON.stringify({ id, nonce: randomUUID(), ts, status: "pending" });
const send = (body) => post(url, body, mac(body, env.OUTBOUND_SECRET));
const body = envelope();
assert.equal(await send(body), 200);
assert.ok((await send(body)) >= 400);
assert.equal(await send(envelope()), 200);
assert.equal(
  messages(loan).filter((s) => s.includes("Lender notified")).length,
  1,
);
console.log(
  "PASS signed request delivery, duplicate event and replay protection",
);
const lastError = () =>
  query('(await ctx.db.query("failures").order("desc").first())?._id ?? null');
const before = lastError();
assert.ok((await post(url, body, "0".repeat(64))) >= 400);
assert.ok((await post(url, body + " ", mac(body, env.OUTBOUND_SECRET))) >= 400);
assert.ok((await send(envelope(Date.now() - 301000))) >= 400);
await waitFor(
  () =>
    before !== lastError() &&
    query('(await ctx.db.query("failures").order("desc").first()).category') ===
      "rejected envelope",
);
const callback = JSON.stringify({
  nonce: randomUUID(),
  ts: Date.now(),
  payload: { kind: "notify", id },
});
const signed = mac(callback, env.INBOUND_SECRET);
for (const [payload, signature] of [
  [callback + " ", signed],
  [callback, mac(callback, env.OUTBOUND_SECRET)],
  ["x".repeat(4097), signed],
])
  assert.equal(await post(endpoint, payload, signature), 403);
assert.equal(await post(endpoint, callback, signed), 200);
assert.equal(await post(endpoint, callback, signed), 403);
console.log(
  "PASS invalid, edited, expired and oversized messages, directional keys, signed callback replay and error workflow",
);
for (const next of ["approved", "returned"])
  call(owner, "loans:change", { id: loan, next });
await waitFor(() => outbox().filter((x) => x.done).length === 3);
call(owner, "tools:remove", { id: tool });
console.log("PASS request, approval and return each acknowledged by n8n");
// Backdate a separate local test loan through the operator import tool, never through an app endpoint.
const agedTool = makeTool("Reminder check " + run);
const { lender, borrower: member } = query('await ctx.db.get("' + loan + '")');
const dir = mkdtempSync(join(tmpdir(), "lendloop-")),
  file = join(dir, "loans.json");
writeFileSync(
  file,
  JSON.stringify([
    {
      tool: agedTool,
      name: "Reminder check " + run,
      lender,
      borrower: member,
      start: "2020-01-01",
      end: "2020-01-02",
      status: "approved",
    },
  ]),
  { mode: 0o600 },
);
try {
  cli("import", "--table", "loans", "--append", "-y", file);
} finally {
  unlinkSync(file);
  rmdirSync(dir);
}
const aged = query(
  '(await ctx.db.query("loans").withIndex("calendar",q=>q.eq("tool","' +
    agedTool +
    '")).first())._id',
);
for (let pass = 1; pass <= 2; pass++) {
  execFileSync(
    "docker",
    [
      "compose",
      "--env-file",
      ".env.automation",
      "run",
      "--rm",
      "n8n",
      "execute",
      "--id=llDailyReminder1",
    ],
    { stdio: "ignore", timeout: 100000 },
  );
  const records = query(
    '(await ctx.db.query("reminders").withIndex("key",q=>q.eq("key","' +
      aged +
      ":" +
      today +
      '")).take(2)).map(x=>x.done)',
  );
  assert.deepEqual(records, [true]);
  assert.equal(
    messages(aged).filter((s) => s === "Overdue reminder sent").length,
    1,
  );
  console.log(
    "PASS reminder pass " + pass + " with one completed daily receipt",
  );
}
call(owner, "loans:change", { id: aged, next: "returned" });
call(owner, "tools:remove", { id: agedTool });
