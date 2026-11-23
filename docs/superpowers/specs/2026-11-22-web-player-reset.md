# Web GM Character Reset — Design

## Scope
Implement option B as a per-character operation initiated from the GM Web UI. One click targets exactly one selected character and its owning server.

Preserve:
- Character UID, name, sex, profession/job, account/channel identity, source server, creation/login history, and moderation state.
- MariaDB recharge/payment/order history and entitlement/claim records.
- Friend relationships and social data, including their Redis keys.
- All other characters and all other servers.

Reset:
- Character level/map/position/bag capacity and progression fields to the server current new-character configuration.
- Character resources, hero roster/skills/equipment, inventory and warehouse, quests/stages, activity progress, and per-character ranking state.
- Only the target character gameplay Redis cache in Game Redis DB 10.

Never:
- FLUSHDB or delete DB 10/11 globally.
- Touch Cross Redis DB 11, account rows, friend relations, payment/order records, or another character keys.
- Reset an online character. Redis status must be known and offline, and the server online sorted set must agree.
- Claim that freeze alone disconnects a currently online player.

## Execution protocol
1. Preview resolves the exact server/character, checks DB/Redis availability and offline state, and shows the reset scope.
2. Execute requires the exact UID typed by the admin.
3. Acquire a per-character Redis lock; recheck offline state.
4. Temporarily freeze only a previously-normal character to block new logins. Preserve the original moderation fields.
5. Snapshot all affected DB rows and target Redis keys to a private backup file before mutation.
6. Apply the DB reset in one MariaDB transaction, reusing the same defaults and initialization rows as the current GateServer character-creation flow.
7. Delete only target gameplay Redis keys; preserve friend/social keys and rebuild the target PlayerInfo hash with initial profile/progression values while keeping online identity fields.
8. Verify DB defaults, Redis PlayerInfo fields, no online-set membership, and preserved friend/payment records.
9. Restore the original freeze state and release the lock. If any step fails, restore DB and Redis from the snapshot; if rollback cannot be verified, leave the character frozen and report the backup identifier.

## Deployment
No Game Server source/build/restart is part of this design. The GateServer already checks freeze state at login and reads the character from MariaDB. Web changes require Nuxt build and the documented PM2 restart only. Do not use start-servers.ps1 unless a later, evidence-backed change actually modifies Game Server code.

## Verification
- Unit tests for reset scope, protected tables/keys, offline-state fail-closed behavior, UID/server validation, and default-field construction.
- API tests for preview/execute authorization, typed UID confirmation, online refusal, locking, backup-before-mutation, rollback, and audit logging.
- Existing Web test suite and production Nuxt build.
- Runtime verification against the actual Web process, MariaDB, and Redis; do not execute a live character reset as part of deployment.
