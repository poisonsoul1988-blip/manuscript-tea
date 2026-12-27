# 0005: Public Swagger viewers with explicit token authorization

Status: Accepted. Supersedes only the documentation access decision in 0004.

The owner requires both Swagger viewers to open without an administrative login. Serve the client viewer at `/docs/client` and the complete viewer at `/docs/admin`. Both generated specifications are public. Keep the terminal API link and administrative Swagger tab absent.

Use the standard Swagger HTTP Bearer authorization dialog. Do not import an application session or replace an explicitly entered token. Swagger holds authorization in memory and clears it on a page reload. The client specification excludes administrative operations. The full specification includes all registered operations.

The server still requires a valid session token and the appropriate role for protected API requests. Client and administrative sessions remain separate. Public documentation exposes route descriptions and schemas, not account or catalog draft data. The legacy `/app/docs` address redirects to the standalone administrative viewer without a login guard.

Serve the viewers from the backend with the existing local Swagger assets. This removes the optional React renderer and its automatic session interceptor. It requires no new library, service, or database change.
