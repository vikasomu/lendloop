# Delivery checklist

- [x] Isolate the project and confirm public GitHub visibility
- [x] Enforce ownership, administrator permissions, loan transitions and concurrent approval checks
- [x] Implement the public library and member dashboards
- [x] Import and publish all three workflows in Docker n8n 2.50.12
- [x] Verify signed notifications, rejection logging and duplicate-free daily reminders locally
- [x] Pass lint, strict type checking, 17 Vitest tests and a production build
- [x] Deploy Convex production and Vercel, verify HTTP and two-session borrowing
- [x] Verify admin grant, admin dashboard access and revocation with a disposable Clerk user
- [x] Review security, retain the shadcn license, scan Git history and document operation

## Environment boundaries

- [x] Use the requested local Docker fallback for automation. Hosted loan events report that notifications are unconfigured and do not retry missing configuration.
- [ ] Before a real launch, configure owned production Clerk credentials and a persistent HTTPS n8n host. See [production readiness](docs/production-readiness.md).
