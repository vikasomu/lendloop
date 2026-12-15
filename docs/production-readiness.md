# Production readiness

The public demo uses a development Clerk instance. Use separate owned development and production instances, verified domains, restricted redirect origins, MFA for operators and distinct deployments before onboarding a community. Remove test identities and demo records from any real environment. Define neighborhood membership and a safe pickup policy. The demo assumes one shared neighborhood with pickup arranged separately.

| Area | Before launch |
| --- | --- |
| Network | TLS and HSTS, allow only necessary webhook routes, proxy body and IP limits, private editor and database networks, restricted egress, isolated task runners |
| Keys | Secret manager per stage, least privilege, scheduled rotation with a coordinated pause or dual-key window, encrypted backups of the n8n encryption key kept separately |
| Recovery | Schedule encrypted Convex exports and database snapshots, version workflow definitions, restore into an isolated stack, verify row counts, permissions and idempotency records, then replay unsent work. Agree recovery time and data-loss targets and rehearse failover. |
| Audit | Forward privileged events to access-controlled tamper-resistant storage. Correlate operator actions with identity logs. Investigate unexpected badge changes and denials. |
| Monitoring | Alert on oldest unsent event, exhausted attempts, missed schedule heartbeat, expired leases, signature rejection spikes, rising latency and delivery reconciliation gaps. Watch the error workflow via an independent channel. |
| Scaling | Replace local SQLite with backed-up Postgres, use Redis-backed n8n queue mode and isolated workers, share encryption keys securely, tune concurrency below callback limits, benchmark reminder pagination and failures. |
| Retention | Keep execution payload saving disabled, prune operational records under an approved schedule, minimize PII in support tools and define account deletion and loan retention rules. |

## Healthcare boundary

Do not enter patient data. This marketplace has no clinical data controls or compliance certification. A healthcare deployment would require a formal risk and privacy assessment, purpose limitation, documented lawful basis, data classification and residency decisions, patient rights processes, breach response drills and independent security validation. Review all vendors and subprocessors for contractual controls, DPAs and BAAs where applicable. Confirm that the exact plans and services are eligible. Require tenant isolation, workforce identity lifecycle management, fine-grained access, encryption and key governance, tamper-evident access logs, minimum-necessary disclosure, tested recovery and periodic access reviews. No HIPAA or GDPR compliance claim is made.
