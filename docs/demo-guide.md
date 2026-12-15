# Five-minute interview walkthrough

Use two separate browser profiles and a dedicated development project. Open the local stack to show successful notifications. The public demo has no hosted n8n endpoint.

**0:00–0:45 · Public boundary**
Show the phone layout and the read-only inventory. Open `convex/tools.ts` and point out the projection. Public callers cannot retrieve owner IDs, request history or descriptions. A tool name is intentionally public.

**0:45–1:40 · Identity and discovery**
Sign in as a lender, list a tool and edit its condition. In the other profile, filter by category and request tomorrow through Friday, or another valid future range. Explain that Clerk establishes identity while Convex checks ownership on every write. The owner comes from the verified subject.

**1:40–2:40 · Approval under contention**
Submit a second overlapping request. Approve one from Incoming Requests, then try approving the second. Explain that the calendar read, status write and outbox insert share a transaction. Inclusive end dates make a same-day handoff conflict. Decline the remaining request. Point to the concurrent approvals test.

**2:40–3:45 · Delivery and recovery**
Expand Recent activity. Show the n8n notification workflow, its signed callback and the recipient-specific mock receipt. Discuss loss of the HTTP response after commit. A new transport nonce allows retry while the outbox ID prevents a second delivery. An invalid signature triggers a sanitized error. In the hosted demo, a configuration failure is visible instead.

**3:45–4:25 · Reminders**
In a development database with an approved loan ending before today, run the reminder workflow twice. Show one reminder per loan and UTC date. Explain the lease, stale-worker rejection and provider idempotency. Without an aged fixture, demonstrate the fake-clock test in `tests/market.test.ts`.

**4:25–5:00 · Administration and trade-offs**
Mark the loan returned and check that the listing reappears. Use a separately provisioned administrator to mark a different lender trusted. Close with the production boundaries, including an owned Clerk production instance, a persistent HTTPS automation host, monitoring and rehearsed recovery.
