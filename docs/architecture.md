# Data and reliability

The Next.js App Router serves one reactive workspace. Clerk signs a short-lived JWT with audience `convex`. Convex checks its configured issuer and audience before resolving the subject. The first authenticated registration creates a standard account. The UI uses live queries so one lender's action updates the borrower's view.

| Table | Purpose and lookup |
| --- | --- |
| users | Unique Clerk subject by indexed transactional lookup, administrator flag and lender badge |
| tools | Owner, condition, description, category and availability, indexed by owner and stock/category |
| loans | Participant references, immutable name at request time, inclusive UTC dates, status, calendar and due-date indexes |
| events | Immutable recent activity by loan, with an internal recipient for mock deliveries |
| outbox | One intent per transition, current attempt count and receipt state |
| reminders | Unique loan and UTC day key checked in the claim transaction, lease token, expiry and receipt |
| receipts | Signed request nonce and expiry, indexed for rejection and incremental cleanup |
| batches | Cursor for the current UTC day's overdue scan |
| audit / failures | Privileged changes and sanitized workflow diagnostics, timestamped by Convex |

## Loan integrity

Borrower cancellation and lender approval or decline require pending status. Only the recorded lender can return an approved loan. Other states are terminal. An approved loan whose end date precedes today is overdue. A future approval reserves the listing immediately, which makes the public catalogue conservative. Members can still request non-overlapping dates. The lender must resolve pending requests before deletion, and must record a return for each approval. History survives listing deletion.

Approval reads approved bookings for that tool ending on or after the requested start and tests whether their start precedes or equals the requested end. Convex retries conflicting transactions against a fresh snapshot. The reservation flag, loan record, timeline, outbox and scheduled task commit together. Filtering a large future calendar can still be expensive. A higher-volume service could maintain a dedicated occupancy index.

## Delivery

Each action signs a fresh envelope for the same outbox ID. n8n verifies it and signs a callback that binds the original nonce and timestamp to that ID. The callback commits both the mock inbox entry and acknowledgement. Convex resolves the audience internally. Pending and cancelled events go to the lender, other transitions to the borrower. A successful HTTP status without a receipt still counts as failure. Failed attempts appear on the timeline. A missing or invalid webhook destination or outbound signing key blocks the row immediately and records a configuration warning once. Historical repeated configuration warnings are collapsed in the UI. Operators must reconcile blocked records after restoring configuration. Transient failures receive up to five attempts with delays of 30, 60, 120 and 240 seconds. Exhausted rows require operator review. A platform interruption before the failure mutation requires reconciliation of the scheduled job with the outbox.

Daily reminders use a UTC midnight pass and recovery passes every 15 minutes. Each pass takes up to 50 overdue loans. The cursor cycles after reaching the end. Each claim holds a ten-minute lease. A later pass replaces stale leases. A stale worker cannot acknowledge the replacement. The callback checks the loan is still approved, verifies the lease and inserts the mock receipt only once. Jobs are processed as individual HTTP items with three HTTP attempts. Lost acknowledgements can cause a rejected replay even when the original succeeded. Check receipts before manual intervention. The mock log is atomic inside Convex. **Exactly-once external delivery requires provider-level idempotency** using the event ID or loan/day key.

The error workflow stores execution ID, known workflow name, failure class, retry ancestry and database timestamp. An unavailable event ID is marked explicitly because the error trigger lacks the failed input when execution storage is disabled. Convex also records the outbox ID, attempt and failure category on dispatch failure, including failures before n8n starts an execution. The outbox links those failures to loans. Monitor n8n independently for callback outages.
