# Server-age gacha rotation

The game uses the main server's ServerList.openTime, rounded down to midnight in Thailand.
Slot 1 is pool 4. Each of the 30 slots lasts seven calendar days. Day 211 starts slot 1 again.
Each pool has its own slot, even when the previous GM scheduler paired two pools.
The opening date survives restarts. Downtime counts towards the rotation.

GachaRotation in ServerModels is shared with AdminAPI. It projects the current or next
window over legacy runtime XML without rewriting it. Zone sends that schedule to clients
and refreshes the linked activity windows at rollover. The bundled DrawTime.xml mirrors
the slot order for clients before a live snapshot arrives. Update both copies and run
the rotation tests when changing the order. No manually entered end date is required.

The admin page reads GET /api/gacha/time via GET /api/gacha/rate-up. The schedule has
no write endpoint. Character weights and custom UP rules are managed separately.
Release the server, client and web changes together to avoid legacy client restrictions.

## Character weight updates

Character rates are weights within the selected rarity, not overall percentages.
Pity rules and rarity-tier probabilities are separate server settings. Any
character listed in the selected pool can be set to weight 0, including the last
character with a positive weight in its rarity.

## Verification without a build

Run `npm run test:gacha` from DLGM. These tests use mocked network/Nitro handlers
and in-memory TypeScript execution; they do not contact the live game, change
pool schedules, or send mail. Do not use the general test command as a substitute:
the repository's separate sendmail tests can perform live operations.

Verify the active slot and its linked activities against the Zone snapshot at midnight.
Run tests/GachaRotationRegression.cs against the WSL runtime assemblies and data,
then run BuildTools/test-hero-draw-visibility.lua for both client Lua trees.

## Independent custom UP pool (ID / Type 10000)

Pool 10000 now uses Type 10000, not Tang San's Type 3. Its quality/pricing row,
Ratio10000/Quality10000 hero columns and saved draw/pity counters are separate.
Existing Type 3 records are not copied, reset or modified; the custom counter
starts at zero. The default custom pool uses the former prices (300/2000 diamonds),
seven draws, ticket IDs 4007/4008, and an SSR pity threshold of 99. It has no fixed
Tang San pity hero, introductory forced heroes, multi-draw rarity cap or hidden
minimum-rarity rule. Its normal rarity probabilities follow its own weights.

The custom card has a settings panel for prices, ticket IDs, SSR pity and rarity
weights; the existing hero-weight editor now edits Ratio10000 independently.
Ticket IDs can be disabled with 0 or selected from existing draw-ticket IDs.
Using the same ID as another pool intentionally shares that inventory item;
separate configuration does not create a new item/asset.

The new `/api/gacha/quality` API requires the updated AdminAPI binary. No protocol
change is required for Type 10000. Do not assume the currently running server has
loaded the new XML simply because the files have changed. Deploy the updated
AdminAPI and the scoped live reload implementation documented above, then save
through GM. Codex did not build, restart or trigger a full reload.

The data migration was applied to both RuntimeData templates and the current
artifacts/Debug runtime XML, preserving the runtime pool's existing opening and
closing times. The previous XML files were backed up in temporary directories.
For another runtime root, use:
`python scripts/initialize_custom_gacha.py --draw-dir <runtime-root>/Data/XML/Draw`
from Game_Server. The migration is idempotent and preserves existing custom edits.
Server-side no-build migration tests: `python scripts/test_custom_gacha.py`.
