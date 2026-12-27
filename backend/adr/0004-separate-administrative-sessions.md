# 0004: Separate administrative sessions and documentation

Status: Accepted. Supersedes the shared session and documentation access decisions in 0002.

A sign-in to administration previously restored the same account in the public terminal. The owner requires independent applications. Keep the shared implementation, but use separate client and admin audiences. Each audience has its own HttpOnly refresh cookie, cookie path, browser lock, session event, and bootstrap refresh. The private application selects the audience from its route and starts a separate query cache when the audience changes.

Store the audience on each database session. Access, refresh, and sign-out queries require the expected audience. Admin login checks the master or support role before creating a session and within the existing account authority transaction. An administrative credential cannot authenticate a client request, and a client credential cannot authenticate an administrative request. Existing token signing, rotation, revocation, rate limits, and origin checks remain in use.

The additive migration assigns existing sessions to the client audience. It preserves accounts, catalog records, and sessions. Administrators must sign in again through the administrative form. Signing in to administration does not terminate an existing client session. Account identity and password changes still revoke all affected sessions.

Both OpenAPI specifications require an administrative session and role. Remove the terminal API link and the administrative Swagger tab. The complete viewer is a separate protected page at `/app/docs`. Legacy documentation URLs redirect there. Swagger assets remain public because they contain no project specification or credentials. Public catalog and client account endpoints remain available to their intended users.

This adds a session audience and a second cookie. It does not add another service or deployment. Client accounts use the terminal; master and support accounts use administration. Each session lookup also checks the current account role. Legacy shared administrative credentials therefore cannot restore a client session. An administrator who needs client features uses a separate client account.
