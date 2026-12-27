# 0002: Tea terminal and administration

Status: Accepted.

The product has a public tea terminal and a protected administration workspace. Keep the template's website, webapp, API, and contract packages. The website renders public page shells at build time and loads current catalog data in the browser. Account pages and administration remain in webapp. Catalog edits become visible on the next data request without a website rebuild. Search engines receive page metadata, but individual catalog entries are not pre-rendered in this version.

Public pages need registration and login dialogs. Extract the existing browser session implementation into a shared browser package. Both applications use that implementation and the existing server session rotation and revocation. Keep refresh credentials in HttpOnly cookies and access credentials in memory. Configure development proxies so navigation between public pages and the private workspace uses one browser origin. Independent static deployments must use the same domain and route the API and workspace paths.

Keep the internal user role for clients. Rename the administrator role to master and add support. Support can manage clients, support accounts, and catalog records. It cannot change a master, grant the master role, or elevate itself. Authority changes use the existing authentication locks and revoke affected sessions. The last master must remain available.

Nicknames use Latin letters and digits and are case-sensitive. Email addresses use the template's lowercase normalization. Public registration cannot set a role. Password recovery and native token routes are not exposed in this release. Existing internal maintenance is retained where other template modules use it.

Use one API with a public client specification and a protected complete administrative specification. Generate both from registered OpenAPI routes. Embed the administrative Swagger viewer in the authenticated workspace so it can request the complete specification and execute requests through the current session transport. Do not store access tokens in browser storage.

Catalogs contain teas, spaces, and events. Prices use USD. Events use Europe/Berlin and store the start instant in UTC. There are no orders, reservations, payments, or attendance records in this release. Guests see disabled future actions with the agreed explanation. Authenticated users see the same future actions without the guest restriction. Those actions do not create data.

Use the template's storage abstraction for catalog photographs. Only administrators upload photographs. Public reads require a published catalog reference. Local filesystem storage is for development; the existing production S3 requirement remains.

The initial master is created once from local credentials. Repeated setup does not reset an existing password. Do not copy template Git history or remote configuration.
