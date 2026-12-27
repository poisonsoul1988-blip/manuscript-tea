# Public tea terminal

React Router builds static HTML for the home page and the collection, spaces, and events pages. Current catalog records load through shared API contracts after hydration. The website build does not depend on a live API.

Catalog edits appear on the next request. The initial HTML provides page metadata and a public shell; individual product records are not pre-rendered. A future requirement for search-engine indexing of individual records needs a separate rendering or rebuild decision.

## Browser behavior

The terminal uses the shared @manuscript/browser session and form implementation. Registration and login open in dialogs. Successful authentication leaves the visitor on the home page. Refresh credentials stay in HttpOnly cookies. The terminal and account pages use the client session. Administrative sign-in and sign-out do not change it.

Guest order, reservation, and participation controls are unavailable and explain that registration or login is required. Hover, keyboard focus, and touch must all provide that explanation. Authenticated visitors open the private application's request form in a same-origin dialog. The form also has a standalone link if it cannot load inside the dialog.

Catalogs use one wide rectangular card per row. On narrow screens the image moves above the text. The decorative water scene uses the owner-provided video. An optional WebGL renderer distorts water near the pointer. If it fails, video remains usable. Reduced motion uses a still frame. The scene does not control page navigation.

## Local services and hosting

The terminal has no API documentation link. Both standalone Swagger viewers and their specifications are public. Protected API operations require an explicit token with the appropriate role.

The development server uses port 4321. It proxies the API, documentation, and /app workspace paths. Use http://127.0.0.1:4321 as the local entry point. Production publishes build/client as static files and routes private workspace and API paths separately under the same origin. See the project README for startup and host routing.

The shared real-backend Playwright journeys in webapp cover the interactive public flows. Final visual review belongs to the owner.

