# LendLoop

**Borrow what you need. Lend what you don't.**

[Live demo](https://lendloop-bay.vercel.app) · [GitHub](https://github.com/vikasomu/lendloop) · [Five-minute walkthrough](docs/demo-guide.md) · [Progress](PROGRESS.md)

A neighborhood tool library for browsing equipment, lending it out and tracking returns. The Vercel demo uses production Convex and a Clerk development instance. The three n8n workflows run locally with Docker and local Convex. On the hosted demo, loan changes still commit and the activity feed reports that notifications are not configured. No real email or SMS is sent. Use test data only.

![Desktop library with sample local listings](docs/library-1360.png)

[Mobile screenshot](docs/library-390.png) · Both screenshots show the running local production build with fixture listings. The live catalogue depends on members' listings.

## What works

- Guests see available names and categories. Members can browse by category and reservation status, list tools, edit their own listings and remove listings without unresolved requests.
- Separate incoming and outgoing views support dated requests, approval, decline, cancellation and lender-confirmed returns. Each card shows status and recent activity. Overdue is derived from the UTC return date.
- Administrators review all loans, remove eligible listings from Browse Tools and manage Trusted Lender badges. There is no public role setter.
- Clerk authenticates members. Convex transactions enforce permissions and booking rules. Signed n8n workflows write mock notifications, daily reminders and sanitized failure records.

## Architecture

Next.js App Router, strict TypeScript, Tailwind CSS, [shadcn/ui Button](docs/shadcn-license.md), Lucide, Clerk, Convex and n8n. Vitest with convex-test exercises domain logic. Playwright drives real Clerk sessions. The lockfile pins dependencies.

```mermaid
flowchart LR
  Guest -->|name and category| Public[Convex preview]
  Member --> UI[Next.js on Vercel]
  UI <--> Clerk
  UI -->|Clerk JWT| DB[Convex queries and mutations]
  DB -->|atomic intent| Outbox
  Outbox --> Action[Scheduled action]
  Action -->|signed envelope| Notify[n8n notification]
  Notify -->|signed receipt| HTTP[Convex HTTP]
  Timer[n8n schedule or manual] -->|signed claims and receipts| HTTP
  Notify -. failure .-> Errors[n8n error handler]
  Timer -. failure .-> Errors
  Errors -->|sanitized report| HTTP
  HTTP --> DB
```

See [data model, retry policy and trade-offs](docs/architecture.md), [security and signing protocol](docs/security.md) and [production readiness](docs/production-readiness.md).

## Local setup

Use Node 24, npm and Docker Compose v2. Start from a clean checkout. Keep credentials out of Git, workflow JSON and terminal history.

```sh
git clone https://github.com/vikasomu/lendloop.git
cd lendloop
npm ci
CONVEX_AGENT_MODE=anonymous npx convex dev
```

This selects an isolated local backend on a fresh checkout. The first push can stop for a missing issuer. Keep the generated deployment and URL settings in `.env.local`. A logged-in developer can also select local hosting interactively with `npx convex dev --configure`. Confirm the selected deployment before changing data.

1. Create a Clerk development application. Enable the [Convex integration](https://docs.convex.dev/auth/clerk) or create the JWT template named `convex` with audience `convex`. Copy the application domain including HTTPS, without a trailing slash.
2. Add the Clerk publishable and secret keys and sign-in settings from [.env.example](.env.example) to `.env.local`. The secret key is server-only. Run `npx convex env set CLERK_JWT_ISSUER_DOMAIN` and enter the issuer when prompted.
3. Start or restart `npx convex dev`. In another terminal run `npm run dev` and open [localhost:3000](http://localhost:3000). Use separate profiles for the lender and borrower. Create the first listing to populate the empty catalogue.

| Setting | Where it belongs |
| --- | --- |
| CONVEX_DEPLOYMENT | Local CLI deployment selector |
| NEXT_PUBLIC_CONVEX_URL, NEXT_PUBLIC_CONVEX_SITE_URL | Convex client and HTTP origins supplied by the CLI. The application uses the client URL. |
| NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY | Next.js client and server respectively |
| NEXT_PUBLIC_CLERK_SIGN_IN_URL, NEXT_PUBLIC_CLERK_SIGN_UP_URL | Clerk routes under /sign-in and /sign-up |
| NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL, NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL | Return to / after authentication |
| CLERK_JWT_ISSUER_DOMAIN | Convex environment, must match the Clerk instance |
| NOTIFY_URL | Convex environment, full n8n webhook URL |
| OUTBOUND_SECRET, INBOUND_SECRET | Shared by Convex and Docker, distinct for each direction |
| CALLBACK_URL, N8N_ENCRYPTION_KEY | Docker only, Convex HTTP endpoint and persistent n8n encryption key |
| TEST_URL, OPERATOR_TEST_DEPLOYMENT | Optional browser-test target and explicit operator test deployment name |

## Run the workflows

Use a fresh, dedicated Compose volume. The commands below assume the local Convex defaults of ports 3210 and 3211. Adjust the callback if the CLI chose another port. Docker Desktop must be able to reach the host. Never regenerate the encryption key for an existing volume.

```sh
# Run once, in a fresh checkout
(
  set -euC
  umask 077
  {
    for key in INBOUND_SECRET OUTBOUND_SECRET N8N_ENCRYPTION_KEY
    do
      printf '%s=%s\n' "$key" "$(openssl rand -hex 32)"
    done
    echo CALLBACK_URL=http://host.docker.internal:3211/automation
  } > .env.automation
)
grep -E '^(INBOUND|OUTBOUND)_SECRET=' .env.automation | npx convex env set
npx convex env set NOTIFY_URL http://127.0.0.1:5678/webhook/lendloop
sh n8n/bootstrap.sh
```

The bootstrap script stops this Compose service, imports [all three exports](n8n/workflows) into n8n 2.50.12, publishes the error handler first, publishes both callers and starts the service. Reimporting replaces the matching workflow IDs. Back up local edits first. Open [the local editor](http://localhost:5678), finish owner setup and restrict editor access. Use **Run now** in the reminders workflow for a manual pass. The manual path uses the same signing code. The workflow also runs at midnight UTC and every 15 minutes for pagination and recovery.

Make a request and expand Recent activity. In Convex inspect outbox.done and the events collection. For reminders use a past-due approved fixture in an isolated database. Repeated runs should yield one completed record per loan/day. An unsigned POST to the local webhook should fail and create a sanitized failures entry. No contact information is needed. The browser never receives the automation keys.

### Verify the full local integration

With the dedicated anonymous local deployment running on ports 3210 and 3211, run `npm run test:automation` from the repository root. This test needs Node 24, the Docker CLI, the running workflows and the local settings in `.env.local` and `.env.automation`. It refuses cloud deployment selectors and custom endpoints. Use a small isolated database.

The script creates test identities, a request and a backdated approved loan using local operator access. It checks n8n notification callbacks for all three lifecycle steps, signature tampering, replay rejection, duplicate delivery, the error workflow, and two reminder runs for the same UTC day. It returns the fixtures and removes the test listings. Historical test users, loans, audit records and failure reports remain in the local database. The manual reminder workflow processes **all** eligible local records. Do not run against real data.

## Operator access

Sign in once as the intended member. Verify that person's Clerk subject in the correct dashboard. From an authenticated Convex operator CLI targeting the intended project, run the following with the actual subject. Add `--prod` only when intentionally managing production.

```sh
npx convex run users:provision '{"subject":"USER_SUBJECT","admin":true}'
```

Repeat with false to revoke. This function is internal. Browser clients cannot call it. The administrator can grant badges to other members only. Access changes are reactive and audited.

## Verification

```sh
npm run lint
npm run check
npm test
npm run build
npx playwright install chromium
npm run start -- -p 3025
# Separate terminal
npm run e2e
```

Create development-only Clerk accounts `lendloop-owner+clerk_test@example.com` and `lendloop-neighbor+clerk_test@example.com` first. The Playwright Clerk helper uses short-lived sign-in tickets. The browser tests cover mobile and desktop layout, listing creation and editing, filtering, a simulated UTC day change, reservation status, returns and removal. The optional operator test requires an authenticated Convex CLI and OPERATOR_TEST_DEPLOYMENT matching TEST_URL. It creates a disposable Clerk identity, checks admin access and revokes it in cleanup. The test leaves an audit trail. Use a dedicated test project. CAPTURE=1 refreshes public screenshots.

GitHub Actions runs lint, type checking, tests and a production build on PRs and pushes to main. Configure the repository variable CLERK_TEST_PUBLISHABLE_KEY for builds. For the optional manual browser job configure TEST_URL and the Actions secret CLERK_TEST_SECRET_KEY for a dedicated testing environment. Never grant deployment administrator credentials to PR jobs.

## Deploy

1. Use `npx convex login` and select a cloud project. Set the production issuer with `npx convex env set --prod CLERK_JWT_ISSUER_DOMAIN`. Run `npx convex deploy` and record the production client and HTTP origins.
2. Link the project with `npx vercel link`. Set the production client URL and Clerk settings in Vercel. Deploy with `npx vercel --prod`. Verify the public endpoint and two separate sessions. For a real launch use production Clerk credentials, domain verification and a dedicated production issuer.
3. For hosted automation run the pinned n8n container on persistent storage behind HTTPS. Use fresh secrets. Set CALLBACK_URL to the production Convex site origin plus /automation and NOTIFY_URL to the protected webhook origin plus /webhook/lendloop. Configure both directional secrets on both systems. Keep the editor private. Import and publish the workflows. Verify acknowledgements and stale lease recovery before enabling real notifications.

## Scope and disclosure

The demo assumes a single neighborhood and offline coordination. Reservations hide a tool from the public preview until all approved loans are returned. Other dates can still be requested when signed in. Large deployments need stronger abuse controls, monitoring and a durable recovery process. No hosted n8n instance is included.

OpenAI Codex assisted with design, implementation, tests, documentation and deployment. The application has no AI feature. The shadcn/ui component retains its [MIT notice](docs/shadcn-license.md).
