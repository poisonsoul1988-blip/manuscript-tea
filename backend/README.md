# Backend

Bun and Hono serve the API. Prisma uses PostgreSQL. Package versions and scripts are in [package.json](package.json). [AGENTS.md](../AGENTS.md) defines module boundaries.

## Local development

Use Docker Engine with Compose. The local Windows setup uses Ubuntu 24.04 in WSL 2 without Docker Desktop. Dot-source scripts/use-local-tools.ps1 before running commands from PowerShell. Check it before database work:

```bash
docker compose version
docker info
```

From the repository root:

```bash
cp backend/.env.example backend/.env
docker compose --env-file backend/.env up -d --wait postgres
bun run --cwd backend prisma:deploy
bun run dev:seed
bun run dev:backend
```

In PowerShell, use `Copy-Item` instead of `cp`. Generate `JWT_SECRET` locally before startup. `dev:backend` starts the API and scheduler. The scheduler sends queued local email and performs maintenance.

[.env.example](.env.example) defines local settings. [src/env.ts](src/env.ts) validates them. If the database port is busy, change `POSTGRES_PORT` and the port in `DATABASE_URL` together.

The one-time local seed reads MASTER_EMAIL and MASTER_PASSWORD and creates the master nickname. It refuses production and non-loopback databases. Repeat setup preserves an existing password. Run bun run dev:catalog to import the owner-provided initial catalog without overwriting existing matching records.

### Reset local data

A changed or squashed migration history can cause `P3018`, `P3009`, or schema drift. Do not edit migration history to hide the error. Back up useful data and get approval before deleting it.

For a disposable development database, remove only its service and volume:

```bash
docker compose --env-file backend/.env rm --stop --force --volumes postgres
docker volume rm <compose-project>_postgres_18_data
docker compose --env-file backend/.env up -d --wait postgres
bun run --cwd backend prisma:deploy
bun run dev:seed
```

Find the project name with `docker compose --env-file backend/.env ls`. Check the volume name against [docker-compose.yml](../docker-compose.yml). Do not use `down -v`: it also deletes local storage data.

## Configuration

Use the environment schema instead of copying its validation rules into documentation. Production needs HTTPS origins, secure cookies, a strong JWT secret, and persistent S3 storage.

Set `RATE_LIMIT_STORE=database` when more than one API process serves requests. Run scheduled jobs to remove expired sessions, reset tokens, and rate-limit rows.

Configure `TRUST_PROXY` only for a trusted ingress and its actual client-IP header. An incorrect header can merge all clients into one rate-limit bucket. `TRUSTED_PROXY_CLIENT_IP_POSITION` has no default. Choose the position that your ingress writes. With the wrong position, the backend reads an address that the client wrote, so the client can bypass IP rate limits.

Email and file procedures are in [Email](../docs/EMAIL.md) and [Storage](../docs/STORAGE.md).

Telegram notifications use `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` from the backend environment. Set the private group's numeric chat ID, not its `t.me` link. Add the bot to the group and allow it to send messages. Keep the token local. Restart the API and background scheduler after changing their environment. The existing outbox drain delivers notifications and retries failures. Without a configured bot, requests remain valid and their notifications stay pending. Administration shows this delivery state. A network failure can cause a repeated Telegram message; the request ID and revision identify it.

The Windows `scripts/start-local.ps1` helper starts the scheduler with the application processes. `scripts/stop-local.ps1` stops its recorded process. The bot sends request notifications; it does not implement replies to `/start` or other chat commands.

Apply the current migrations before starting this version. They add request tables and a submission key. They do not delete or rewrite existing catalog records. Tea needs a known stock value before ordering. Events need a participation price, including an explicit zero for free attendance.

## Authentication

The implementation is in [src/modules/auth](src/modules/auth). Browser refresh tokens stay in HttpOnly cookies. Native token and password recovery routes are not exposed in this release. Browser JavaScript must not store refresh tokens.

Protected requests load the active session and current user. Keep role checks and revocation on the server. Password reset must not reveal whether an account exists. Reset confirmation consumes tokens and revokes sessions in one transaction.

Role changes must not remove the last administrator. Keep password changes, session creation, and role changes under the existing authentication locks.

## API and background processes

GET /openapi/client.json describes client operations. GET /openapi/admin.json requires a master or support bearer session and includes all API operations. The old /openapi.json address redirects to the protected document. `/health/live` checks the process; `/health/ready` checks database access.

The API, scheduler, cron, and worker share the runtime and Docker image. Only the API needs the JWT signing secret. [Background jobs](../docs/BACKGROUND_JOBS.md) explains the other processes.

## Database releases

`db:deploy` checks ownership, applies migrations, restricts runtime grants, and requires a login-capable administrator. The first release can create that administrator from `ADMIN_SEED_*`. Never use the development seed in production.

For existing databases and release recovery, follow [Deployment](../docs/DEPLOYMENT.md).
