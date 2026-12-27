# Deployment

The template provides two independent static builds and one backend Docker image. Choose hosting and deployment tools for the product's audience, data location, and operating needs. This repository does not provision production resources or publish releases.

Build each artifact from a known, immutable source revision with the Bun version in [package.json](../package.json) and the committed lockfile. Record the revision, image digest, and public build configuration with the release. Deploy only on request, from a clean checkout whose selected commit is fully pushed.

## Static applications

Run these commands from the repository root after `bun install --frozen-lockfile`:

| Application | Build command | Publish directory | Public build variables |
| --- | --- | --- | --- |
| Website | `bun run build:website` | `website/build/client` | `VITE_WEBSITE_URL`, `VITE_WEBAPP_URL` |
| Webapp | `bun run build:webapp` | `webapp/build/client` | `VITE_API_URL` |

Set the variables before building. They are public and embedded in the output. Keep secrets out of `VITE_*` variables. Changing these values requires a rebuild of the affected application. Website URLs control canonical links and navigation to the webapp. `VITE_API_URL` selects the backend API.

Both applications use React Router Framework Mode on Vite. The website prerenders its routes at build time. Serve its files with ordinary missing-page handling and an HTTP 404 for unknown paths. The webapp renders in the browser. Its host must return `index.html` for application deep links, including a direct visit to `/app/profile`, while serving existing assets normally. Do not rewrite missing assets to HTML.

Publish the directories independently. Neither application needs a production React Router server. Vite development and preview servers are local tools. `bun run static:precompress -- <directory>` can create compressed assets when the chosen static host supports them.

Send `Cache-Control: no-cache` with the HTML files: `index.html`, the prerendered website pages, and `__spa-fallback.html`. Browsers then check for a new release on each visit. Send `Cache-Control: public, max-age=31536000, immutable` with the hashed files in `/assets/`.

## Backend image and processes

Build from the repository root:

```bash
docker build -f backend/Dockerfile -t <registry>/<project>-backend:<revision> .
```

Resolve and deploy the resulting image by digest. The image's working directory is `/app/backend`. Use the same image for the following processes:

| Process | Container command | Configuration |
| --- | --- | --- |
| Database deployment | `bun run db:deploy` | Migration-owner `DATABASE_URL`, runtime role name in `DATABASE_RUNTIME_USER`, initial administrator seed when needed |
| API | Default image command | Production API environment, runtime-role `DATABASE_URL`, `JWT_SECRET` |
| Scheduler | `bun run start:scheduler` | Production background environment, runtime-role `DATABASE_URL` |
| One job | `bun run start:cron -- <job>` | Same background environment as the scheduler |

Run `db:deploy` to completion before replacing the API or background processes. The API does not apply migrations at startup. Keep migrations compatible with the running version until replacement finishes. A failed database deployment must stop promotion. Schema changes go forward; rollback requires an application version that works with the current schema.

Run the scheduler under a supervisor, or configure an external scheduler to invoke the individual jobs in [Background jobs](BACKGROUND_JOBS.md). Allow graceful shutdown for active jobs.

Only the API needs `JWT_SECRET`. The API and all background processes initialize storage and email adapters. Supply production S3 configuration and credentials to each process, including jobs that only use the database. Enabled email delivery requires provider configuration and credentials in each process. Keep these settings the same for the API and email-draining runners. `db:deploy` needs neither storage nor email configuration.

Use `sslmode=require&sslaccept=strict` in every TLS `DATABASE_URL`. Backend processes connect through node-postgres, which verifies the server certificate and host name for `sslmode=require` and ignores `sslaccept`. `prisma migrate deploy` in `db:deploy` uses Prisma's own driver, which verifies the certificate only with `sslaccept=strict`. Prisma treats `sslmode=verify-ca` and `sslmode=verify-full` as `prefer` and then connects without TLS to a server that does not offer it, so do not use these modes. If the provider uses its own CA, set both `sslrootcert` and `sslcert` to the absolute path of the provider's CA certificate. node-postgres reads the CA from `sslrootcert`, and Prisma reads it from `sslcert`. Do not add `uselibpqcompat=true` in production: with it, `require` encrypts the connection but does not verify the server. node-postgres prints a SECURITY WARNING about `sslmode=require` at startup. This warning is expected; do not follow its advice. pg 9 changes `require` so that it does not verify the server, so review this setting before an upgrade brings pg 9.

### Database roles and first administrator

Create a migration owner and a separate runtime login in PostgreSQL. Use the owner only for database deployment. `db:deploy` checks schema ownership, applies migrations, removes unsafe PUBLIC privileges, and grants the runtime role the required data access. It refuses elevated runtime roles and roles that own database objects. Always supply `DATABASE_RUNTIME_USER` when using a separate runtime login. A missing value skips runtime-role grants.

The command also requires a login-capable administrator. On the first deployment, supply `ADMIN_SEED_EMAIL` and a strong `ADMIN_SEED_PASSWORD` together to this process. Remove them after success and change the password after first sign-in. Reusing the seed can reset the administrator password and revoke sessions. Never use the development seed in production.

An existing database can need an ownership transfer. This utility is independent of hosting. First inventory through the legacy owner or another connection permitted to transfer ownership:

```bash
export DATABASE_URL='<privileged connection>'
export DATABASE_LEGACY_OWNER='<current owner>'
export DATABASE_MIGRATION_USER='<new migration owner>'
bun run --cwd backend db:adopt-owner
```

Review the inventory and obtain approval before applying it:

```bash
export CONFIRM_DATABASE_OWNER_ADOPTION="${DATABASE_LEGACY_OWNER}->${DATABASE_MIGRATION_USER}"
bun run --cwd backend db:adopt-owner -- --apply
unset DATABASE_URL DATABASE_LEGACY_OWNER DATABASE_MIGRATION_USER CONFIRM_DATABASE_OWNER_ADOPTION
```

The utility excludes extension objects and refuses mixed legacy owners. Run `db:deploy` with the new migration-owner connection after the transfer.

## Operator responsibilities

Configure HTTPS, domains, trusted ingress headers, API CORS origins, and secure cookies. Set `RATE_LIMIT_STORE=database` when multiple API processes handle requests. Follow [backend configuration](../backend/README.md#configuration) and the validated environment schema. Keep credentials in a secret manager and separate migration, runtime, and operator access.

Provide PostgreSQL 18 or later, private S3-compatible storage, and any selected email service. Database ID defaults require the native `uuidv7()` function. Configure bucket CORS, version retention, database and object backups, and restore tests. [Storage](STORAGE.md) and [Email](EMAIL.md) describe their application contracts. Hosting choice does not select an email provider.

Monitor API readiness, scheduler failures, outbox backlog, storage failures, and backup recovery. The operator owns resource sizing, updates, release coordination, and rollback procedures. Run `bun run check` before a release. Verify the deployed API and static routing on the chosen host.

## Free cloud demo

The demo uses Railway for the API, PostgreSQL, scheduler, and private catalog bucket. Cloudflare hosts the two static applications and the public gateway. See [the decision](../backend/adr/0007-cloud-demo.md). Keep all services on free allowances. Do not enable a paid plan.

Authenticate Cloudflare locally with `npx wrangler@4.177.0 login`. Use the same pinned CLI version for deployment. Never commit its authorization files. Railway bucket variables use references to `CatalogPhotos`, so credentials stay in Railway.

Build both applications with an empty `VITE_API_URL`, `VITE_WEBSITE_URL=https://manuscript-tea-demo.manuscript-tea-demo.workers.dev`, and `VITE_WEBAPP_URL=https://manuscript-tea-demo.manuscript-tea-demo.workers.dev/app`. Run `bun run check` from a clean release preparation, then commit and push before publishing. Record the resulting commit. Publish the independent static releases in this order:

```powershell
npx wrangler@4.177.0 deploy --config deploy/cloudflare/website.jsonc
npx wrangler@4.177.0 deploy --config deploy/cloudflare/webapp.jsonc
npx wrangler@4.177.0 deploy --config deploy/cloudflare/gateway.jsonc
```

The asset services have no public workers.dev routes. The gateway exposes the browser origin and forwards API traffic over HTTPS. Keep API and authentication responses uncached. The first public visit may need time to wake Railway services. Asset releases remain available when compute is stopped.

Create PostgreSQL 18 with its persistent volume and no public TCP proxy. The database URL uses its `railway.internal` name on Railway's encrypted private network. The API and scheduler use `manuscript_runtime`, not the database owner. Supply production S3 configuration, secure cookies, the public origin allowlist, and new secrets. Use the existing backend Dockerfile, and pin both sources to the release commit. The scheduler command is `bun run start:scheduler`.

For the first deployment only, run `bun scripts/initialize-demo.ts` as the scheduler service's command before starting either normal backend process. Supply `CONFIRM_DEMO_DATABASE_INIT=manuscript-tea-demo`, the `demo` environment, the owner connection in `DATABASE_BOOTSTRAP_URL`, a random 64-character hexadecimal `DATABASE_RUNTIME_PASSWORD`, and initial `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD`. Its ordinary `DATABASE_URL` must use that runtime login and the same database. The script creates the runtime login, uses the existing database deployment procedure, and imports the tracked catalog through the existing catalog service. Tea stock is 1000 grams per tea and event participation is $20. Existing matching records remain unchanged on retries.

Clear or remove the bootstrap URL, confirmation, runtime password input, and administrator seed variables after success. Keep the runtime connection password in the normal connection configuration. Change the scheduler command before redeploying it. Only then start API and normal scheduler. Initialization does not import local users or requests. Telegram remains unconfigured until the owner selects a separate demo bot and chat. Requests are saved; their Telegram notifications remain pending.

The first live release is commit `60427bb1c2a04bd58f13506ecea7227ab61f4b0c`. Both Railway sources are pinned to this revision. Later documentation commits do not change running code. The entry point is https://manuscript-tea-demo.manuscript-tea-demo.workers.dev and administrative sign-in is `/app/login`. Both Swagger viewers remain at `/docs/client` and `/docs/admin`.

The initial operator login is saved locally in the ignored `.tools/demo-master.txt`. Never publish this file or reuse its password in another environment. Keep the current Railway scheduler start command as `bun run start:scheduler`; its bootstrap settings have been cleared. The initial local catalog and private configuration remain unchanged.

### Stop and start

In Railway, open each compute service, then Deployments, then the active deployment menu. Use Remove for API and scheduler first, and PostgreSQL last. This stops compute. Do not use Delete Service, Delete Volume, or Delete Bucket. The database volume and photos remain. Storage still consumes the free allowance. The public static pages can remain visible, but sign-in and catalog requests need the backend.

To resume, redeploy PostgreSQL first and wait for success. Then redeploy the API and scheduler from their recorded release configuration. Never rerun initialization as the normal scheduler command. Removed images have limited retention; a later redeploy can need a rebuild of the pinned source commit. Check readiness, catalog photos, client sign-in, and administrative sign-in after resuming.

Trial credits expire. Select Free in Railway when the trial ends. Keep an export of useful data outside the demo. This setup has no uptime guarantee, automatic backup promise, or permanent retention promise after account expiry.
