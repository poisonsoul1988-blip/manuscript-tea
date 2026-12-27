# 0007: Free cloud demo

Status: Accepted by the owner.

The demo must run without the owner's computer or a payment card. Use Railway Free for PostgreSQL 18, the API, the scheduler, and a private S3 bucket. Use Cloudflare Workers Free for two independent static releases and a small HTTP gateway. This preserves application boundaries and one browser origin. Railway's static Websites do not support the external proxy rewrites this application needs.

The gateway sends API, health, and Swagger requests to a fixed Railway HTTPS origin. Service bindings reach the two static releases. Only private application routes receive the SPA shell. Missing assets and unknown public paths return 404. The gateway does not cache API responses or hold application secrets.

Keep PostgreSQL private. Railway encrypts its private network with WireGuard. Database clients use that network without exposing a public TCP endpoint. Do not disable certificate checks on public connections. The migration process uses the database owner. API and scheduler use a separate login without elevated database privileges.

Initialize an isolated demo database and import only the tracked catalog and photos. Preserve existing records on retries. Do not copy local users, requests, JWT secrets, or Telegram credentials. Use new operator credentials. Remove bootstrap credentials before starting normal background processing.

Free resources have no uptime guarantee. Scheduler polling can keep the database awake. Stop compute explicitly after demonstrations. Keep the volume and bucket. Storage still consumes the allowance while compute is stopped. Free storage does not replace backups, and the bucket does not provide version retention. Do not store important personal data in this demo.

Build and publish from a clean, fully pushed revision. Pin Railway sources to that commit. Publish the static applications first, then the gateway. Apply migrations before starting the API and scheduler. No cloud CI is added.

References: https://docs.railway.com/pricing/free-plan, https://docs.railway.com/networking/private-networking, https://docs.railway.com/websites, https://developers.cloudflare.com/workers/static-assets/binding/.
