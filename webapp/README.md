# Private workspace

React Router renders account and administrative pages in the browser. The public website uses the same browser session implementation. Client and administrative sessions have separate cookies and browser coordination. Account routes use the client audience; administration uses the admin audience. The router basename is /app/. Development Vite assets also use /app/; production assets use /private-assets/.

Use the public local origin at http://127.0.0.1:4321 for normal navigation. Its development proxy forwards /app requests to the private application. The backend must permit the browser origin in CORS_ORIGINS. Keep the public and private interfaces under one origin when deployed.

## Session and features

The shared @manuscript/browser package owns session restoration, cookie mutation coordination, and account cache invalidation. Access tokens stay in memory and refresh tokens stay in HttpOnly cookies. Use useAuth().transport for protected requests and pass cancellation signals. User-owned query keys start with sessionQueryKeys.all. A failed sign-out retains the local account and offers a retry.

Account features include favorites, password changes, tea orders, space bookings, and event attendance. Administration processes requests and manages users and catalogs. Request creation lives at `/app/account/request/:id`. The public catalog embeds this route in a same-origin dialog. Only close and success messages cross that frame boundary; credentials do not. Swagger opens separately at /docs/client and /docs/admin without an application login; it has no navigation tab. /app/docs redirects to the full viewer. Authorize uses an explicitly supplied Bearer token and does not import the application session. Client guards improve navigation; the backend enforces every permission.

Administrators enter event dates in Europe/Berlin. The API rejects missing and ambiguous local times at clock changes. The participation price and tea quantity may be unspecified. They must not be shown as zero.

## UI and verification

Use the shared generated Base UI primitives and the application's Typography component. New product interfaces use Lucide icons. Preserve the theme tokens and component placement rules in AGENTS.md.

Critical browser journeys run through bun run e2e:webapp against real API and PostgreSQL processes. The runner also starts the public site. It checks modal registration, restored sessions, catalog image publication, guest restrictions, and role access. Install the required browser components with bun run e2e:install.

The production build contains a static SPA loading shell. It restores sessions only in the browser and must build without a live backend. Host /app/* through that shell and serve its hashed assets from /private-assets/*.

