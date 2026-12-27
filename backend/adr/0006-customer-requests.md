# 0006: Customer requests and Telegram notifications

Status: Accepted.

Orders, space bookings, and event attendance now replace the first release placeholders. Keep them in the existing API and PostgreSQL database. Shared contracts define each request. Request forms belong to the private webapp. Public catalog actions open those forms in an embedded private application dialog. This keeps order pages in the private application and preserves the catalog behind the dialog.

Use a request record with order lines for tea. Save names and prices with the request so catalog changes do not rewrite history. A tea draft does not reserve stock. Submission reserves stock. A space or event request reserves its resource immediately. Cancellation releases that resource. Confirmed bookings cannot be cancelled by the client. A booking move requires cancellation and a new client request.

Use the existing PostgreSQL transaction lock pattern to serialize resource mutations, including catalog edits. This keeps stock and capacity checks consistent with writes without another service. The tradeoff is that resource writes run sequentially. This is suitable for the current load. Do not hold this lock during network calls.

Queue Telegram notifications through the existing outbox in the same transaction. Use Telegram Bot API with a server-only token and chat ID. Missing configuration leaves notifications pending. Retry delivery without changing the saved request. Telegram does not guarantee deduplication after an ambiguous network failure, so a notification can repeat. Include the request ID and revision. Sending a notification never changes stock or places.

Space bookings use Europe/Berlin, 10:00–22:00, one-hour increments, and a one-hour minimum. All-day bookings cover all opening hours and use the daily tariff. Event participants choose only a count for the published event time. Prices use USD. Unknown stock or price blocks submission instead of treating missing values as zero.
