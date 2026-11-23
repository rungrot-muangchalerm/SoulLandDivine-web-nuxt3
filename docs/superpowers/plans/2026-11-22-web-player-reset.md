# Implementation Plan — Web GM Character Reset

1. Add failing tests for the per-character reset manifest, preserved payment/social data, Redis key allowlist, online-state checks, and new-character defaults.
2. Add a Redis client configured for the Game Redis DB only (DB 10); never connect to Cross Redis DB 11.
3. Add shared reset planning/default helpers that validate the live schema and read the same runtime XML defaults used by GateServer.
4. Add preview and execute API routes with admin authentication, exact server/UID checks, Redis online-state checks, per-character lock, temporary login freeze, private DB/Redis backup, transactional reset, Redis reconciliation, rollback, and operation logging.
5. Add a Reset button and confirmation dialog to the player page. Show the exact character/server, online status, affected record counts, protected data, and require the admin to type the target UID.
6. Run focused tests (RED to GREEN), then the full Web test suite and Nuxt production build.
7. Inspect the actual PM2 process and service health. Notify the user immediately before stopping/restarting only the Nuxt process; do not restart Game Server units.
8. Verify Web to MariaDB/Redis connectivity and the reset preview flow at runtime. Do not trigger a real player reset during deployment.
