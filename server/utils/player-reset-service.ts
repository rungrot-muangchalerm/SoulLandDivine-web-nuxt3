import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { PoolConnection } from "mysql2/promise";
import type Redis from "ioredis";
import { getGameDatabase } from "./database";
import { recordOperationLog } from "./operation-log";
import { loadPlayerResetDefaults } from "./player-reset-defaults";
import { ensurePlayerResetRedis } from "./player-reset-redis";
import {
  PLAYER_RESET_TABLES,
  PLAYER_RESET_PRESERVED_TABLES,
  assertPlayerOffline,
  buildCharacterResetValues,
  buildCharacterResourceResetValues,
  buildInitialPlayerRows,
  buildPlayerInfoResetFields,
  classifyPlayerRedisKeys,
  getPlayerResetTablePlan,
  validatePlayerResetConfirmation,
  validatePlayerResetRows,
  PLAYER_INFO_RESET_FIELDS_TO_DELETE,
} from "./player-reset";

type Row = Record<string, any>;
type RedisDump = { dump: string | null; ttl: number };
type RankMembership = { key: string; type: "zset" | "hash"; member: string; value: string };

const RESET_LOCK_SECONDS = 300;

function positiveId(value: unknown, label: string) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ statusCode: 400, statusMessage: "??? " + label + " ??????????" });
  return id;
}

async function scanKeys(redis: Redis, pattern: string) {
  const keys = new Set<string>();
  let cursor = "0";
  do {
    const result = await redis.scan(cursor, "MATCH", pattern, "COUNT", 500);
    cursor = result[0];
    for (const key of result[1]) keys.add(key);
  } while (cursor !== "0");
  return [...keys];
}

async function scanPlayerKeys(redis: Redis, uid: number) {
  const patterns = [
    "P:" + uid + ":*",
    "Ba:Gr:P:" + uid + ":I",
    "CC:Gr:P:" + uid + ":I",
    "Ba:Bak:*:P:" + uid + ":I",
  ];
  const all = new Set<string>();
  for (const pattern of patterns) for (const key of await scanKeys(redis, pattern)) all.add(key);
  return [...all].sort();
}

async function snapshotRedisKeys(redis: Redis, keys: string[]) {
  const snapshot: Record<string, RedisDump> = {};
  for (const key of keys) {
    const [dump, ttl] = await Promise.all([redis.dump(key), redis.pttl(key)]);
    snapshot[key] = { dump: dump === null ? null : Buffer.from(dump).toString("base64"), ttl };
  }
  return snapshot;
}

async function restoreRedisKeys(redis: Redis, snapshot: Record<string, RedisDump>) {
  for (const [key, state] of Object.entries(snapshot)) {
    if (state.dump === null) await redis.del(key);
    else await redis.restore(key, state.ttl > 0 ? state.ttl : 0, Buffer.from(state.dump, "base64"), "REPLACE");
  }
}

async function scanRankMemberships(redis: Redis, serverId: number, uid: number): Promise<RankMembership[]> {
  const patterns = [
    "Sr:" + serverId + ":*",
    "Rk:*:Gr:*",
    "Se:*:" + serverId + ":Sc",
    "Se:*:" + serverId + ":Ba",
    "CCSe:*:" + serverId + ":Sc",
    "CCSe:*:" + serverId + ":Ba",
    "PoR",
  ];
  const keys = new Set<string>();
  for (const pattern of patterns) for (const key of await scanKeys(redis, pattern)) keys.add(key);
  const memberships: RankMembership[] = [];
  for (const key of keys) {
    const type = await redis.type(key);
    if (type === "zset") {
      const score = await redis.zscore(key, String(uid));
      if (score !== null) memberships.push({ key, type: "zset", member: String(uid), value: score });
    } else if (type === "hash" && key.startsWith("Sr:" + serverId + ":Ca:")) {
      const value = await redis.hget(key, String(uid));
      if (value !== null) memberships.push({ key, type: "hash", member: String(uid), value });
    }
  }
  return memberships;
}

async function removeRankMemberships(redis: Redis, memberships: RankMembership[]) {
  if (!memberships.length) return;
  const pipeline = redis.pipeline();
  for (const item of memberships) {
    if (item.type === "zset") pipeline.zrem(item.key, item.member);
    else pipeline.hdel(item.key, item.member);
  }
  await pipeline.exec();
}

async function restoreRankMemberships(redis: Redis, uid: number, memberships: RankMembership[]) {
  if (!memberships.length) return;
  const pipeline = redis.pipeline();
  for (const item of memberships) {
    if (item.type === "zset") pipeline.zadd(item.key, item.value, item.member);
    else pipeline.hset(item.key, item.member, item.value);
  }
  await pipeline.exec();
}

async function readSchema(connection: PoolConnection) {
  const [rows] = await connection.execute(
    "SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.columns WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION",
  );
  const schema: Record<string, string[]> = {};
  for (const row of rows as Row[]) {
    const table = String(row.TABLE_NAME);
    (schema[table] ??= []).push(String(row.COLUMN_NAME));
  }
  return schema;
}

async function readOwnedRows(connection: PoolConnection, table: string, ownerColumn: string, uid: number, lock = false) {
  const suffix = lock ? " FOR UPDATE" : "";
  const [rows] = await connection.execute(
    "SELECT * FROM " + table + " WHERE " + ownerColumn + " = ?" + suffix,
    [uid],
  );
  return rows as Row[];
}

async function readFriendRows(connection: PoolConnection, uid: number, lock = false) {
  const suffix = lock ? " FOR UPDATE" : "";
  const [rows] = await connection.execute(
    "SELECT uid_low, uid_high, score FROM friend_relationship WHERE uid_low = ? OR uid_high = ? ORDER BY uid_low, uid_high" + suffix,
    [uid, uid],
  );
  return rows as Row[];
}

async function loadResetState(connection: PoolConnection, redis: Redis, serverId: number, uid: number, includeRows: boolean, lockRows = false) {
  const schema = await readSchema(connection);
  const plan = getPlayerResetTablePlan(schema);
  const [characterRows] = await connection.execute(
    "SELECT * FROM character WHERE uid = ? LIMIT 1" + (lockRows ? " FOR UPDATE" : ""),
    [uid],
  );
  const character = (characterRows as Row[])[0];
  if (!character) throw createError({ statusCode: 404, statusMessage: "???????????? UID " + uid });
  if (Number(character.main) !== serverId) {
    throw createError({ statusCode: 409, statusMessage: "UID ??????????????????????????????????" });
  }
  const [resourceRows] = await connection.execute("SELECT * FROM character_resource WHERE uid = ? LIMIT 1" + (lockRows ? " FOR UPDATE" : ""), [uid]);
  const resource = (resourceRows as Row[])[0];
  if (!resource) throw new Error("character_resource is missing for target UID");

  const [timeRows] = await connection.execute("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s') AS serverNow");
  const serverNow = String((timeRows as Row[])[0]?.serverNow ?? "");
  if (!serverNow) throw new Error("Database server time is unavailable");

  const profileKey = "P:" + uid + ":I";
  const profile = await redis.hgetall(profileKey);
  if (!Object.keys(profile).length) throw new Error("Player Redis profile hash is missing");
  if (String(profile.Uid ?? "") !== String(uid)) throw new Error("Redis profile UID does not match target UID");
  if (profile.Name && character.charName && String(profile.Name) !== String(character.charName)) {
    throw new Error("Database and Redis character names do not match");
  }
  const onlineScore = await redis.zscore("OLS:" + serverId, String(uid));
  assertPlayerOffline(profile, onlineScore, serverId);

  const playerKeys = await scanPlayerKeys(redis, uid);
  const classified = classifyPlayerRedisKeys(playerKeys, uid);
  if (classified.unknownKeys.length) {
    throw new Error("Unknown player Redis keys block reset: " + classified.unknownKeys.join(", "));
  }
  if (!classified.profileKeys.includes(profileKey)) throw new Error("Player profile Redis key was not classified");

  const rankMemberships = await scanRankMemberships(redis, serverId, uid);
  const friendRedisSnapshot = await snapshotRedisKeys(redis, classified.preservedKeys);
  const redisSnapshot = await snapshotRedisKeys(redis, [...classified.profileKeys, ...classified.resetKeys]);

  const friendRelationships = await readFriendRows(connection, uid, lockRows);

  const defaults = loadPlayerResetDefaults(useRuntimeConfig().gameDataDir, {
    job: Number(character.job),
    sex: Number(character.sex),
  }, serverNow);

  const counterRows = await readOwnedRows(connection, "game_counter", "uid", uid, lockRows);
  const counterTimeRows = await readOwnedRows(connection, "game_counter_time", "uid", uid, lockRows);
  const current = {
    counters: counterRows[0] ?? {},
    counterTimeList: counterTimeRows[0]?.CounterTimeList ?? "",
  };
  const unixSeconds = Math.floor(Date.now() / 1000);
  const initialRows = buildInitialPlayerRows(uid, defaults, serverNow, unixSeconds, current);
  validatePlayerResetRows(initialRows, schema);

  const currencyNames = Object.keys(resource).filter(name => name !== "uid");
  const resourceValues = buildCharacterResourceResetValues(currencyNames, defaults.resourceDefaults, resource);
  const characterValues = buildCharacterResetValues(defaults, serverNow);
  const profileFields = buildPlayerInfoResetFields({
    uid,
    name: String(character.charName),
    sex: Number(character.sex),
    job: Number(character.job),
    main: serverId,
  }, defaults, profile);

  const [faceRows] = await connection.execute(
    "SELECT uid, typeId FROM items_faceframe WHERE ownerUid = ? AND typeId = ?" + (lockRows ? " FOR UPDATE" : ""),
    [uid, defaults.faceFrame],
  );
  const [chatRows] = await connection.execute(
    "SELECT uid, typeId FROM items_chatframe WHERE ownerUid = ? AND typeId = ?" + (lockRows ? " FOR UPDATE" : ""),
    [uid, defaults.chatFrame],
  );
  if ((faceRows as Row[]).length !== 1 || (chatRows as Row[]).length !== 1) {
    throw new Error("Default face/chat frame entitlement is missing or duplicated; reset is blocked");
  }

  const tableRows: Record<string, Row[]> = {};
  const tableCounts: Record<string, number> = {};
  for (const entry of plan) {
    if (includeRows) {
      const rows = await readOwnedRows(connection, entry.table, entry.ownerColumn, uid, lockRows);
      tableRows[entry.table] = rows;
      tableCounts[entry.table] = rows.length;
    } else {
      const [countRows] = await connection.execute(
        "SELECT COUNT(*) AS count FROM " + entry.table + " WHERE " + entry.ownerColumn + " = ?",
        [uid],
      );
      tableCounts[entry.table] = Number((countRows as Row[])[0]?.count ?? 0);
    }
  }

  return {
    serverId, uid, character, resource, serverNow, defaults, plan, schema,
    initialRows, characterValues, resourceValues, profileKey, profile, profileFields,
    classified, redisSnapshot, friendRedisSnapshot, friendRelationships, rankMemberships,
    tableRows, tableCounts,
  };
}

function summarizeResetState(state: Awaited<ReturnType<typeof loadResetState>>) {
  return {
    serverId: state.serverId,
    uid: state.uid,
    name: String(state.character.charName ?? ""),
    level: Number(state.character.level ?? 0),
    online: false,
    job: Number(state.character.job),
    sex: Number(state.character.sex),
    resetTableCount: state.plan.filter(entry => entry.strategy !== "special").length,
    tables: state.tableCounts,
    friendRelationshipCount: state.friendRelationships.length,
    friendRedisKeyCount: Object.keys(state.friendRedisSnapshot).length,
    rankingEntriesToClear: state.rankMemberships.length,
    protectedTables: PLAYER_RESET_PRESERVED_TABLES,
    protectedRedisKeys: state.classified.preservedKeys,
    defaults: {
      level: state.defaults.level,
      heroId: state.defaults.heroId,
      heroLevel: state.defaults.heroLevel,
      firstTask: state.defaults.firstTask,
      schoolPeriod: state.defaults.schoolPeriod,
      schoolTaskCount: state.defaults.schoolTasks.length,
      initialMapId: state.defaults.mapId,
    },
  };
}

export async function previewPlayerReset(serverIdValue: unknown, uidValue: unknown) {
  const serverId = positiveId(serverIdValue, "serverId");
  const uid = positiveId(uidValue, "uid");
  const connection = await getGameDatabase().getConnection();
  try {
    const redis = await ensurePlayerResetRedis();
    const state = await loadResetState(connection, redis, serverId, uid, false);
    return summarizeResetState(state);
  } finally {
    connection.release();
  }
}

function quoteIdentifier(value: string) {
  const quote = String.fromCharCode(96);
  return quote + value.replaceAll(quote, quote + quote) + quote;
}

function insertSql(table: string, columns: string[]) {
  return "INSERT INTO " + quoteIdentifier(table)
    + " (" + columns.map(quoteIdentifier).join(", ") + ")"
    + " VALUES (" + columns.map(() => "?").join(", ") + ")";
}

async function insertRow(connection: PoolConnection, row: { table: string; columns: string[]; values: unknown[] }) {
  await connection.execute(insertSql(row.table, row.columns), row.values);
}

async function updateOwnedRow(connection: PoolConnection, table: string, ownerColumn: string, uid: number, values: Row) {
  const columns = Object.keys(values);
  const assignments = columns.map(column => quoteIdentifier(column) + " = ?").join(", ");
  await connection.execute(
    "UPDATE " + quoteIdentifier(table) + " SET " + assignments + " WHERE " + quoteIdentifier(ownerColumn) + " = ?",
    [...columns.map(column => values[column]), uid],
  );
}

async function deleteOwnedRows(connection: PoolConnection, table: string, ownerColumn: string, uid: number) {
  await connection.execute(
    "DELETE FROM " + quoteIdentifier(table) + " WHERE " + quoteIdentifier(ownerColumn) + " = ?",
    [uid],
  );
}

function jsonSafe(value: unknown) {
  return JSON.stringify(value, (_key, item) => {
    if (typeof item === "bigint") return item.toString();
    if (item instanceof Date) return item.toISOString();
    return item;
  });
}

async function writeResetBackup(state: Awaited<ReturnType<typeof loadResetState>>, adminUsername: string) {
  const config = useRuntimeConfig();
  const backupId = "player-reset-" + state.serverId + "-" + state.uid + "-" + Date.now() + "-" + randomUUID();
  const directory = String(config.playerResetBackupDir);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const backupPath = join(directory, backupId + ".json");
  const backup = {
    version: 1,
    backupId,
    createdAt: new Date().toISOString(),
    adminUsername,
    serverId: state.serverId,
    uid: state.uid,
    characterRows: state.tableRows.character ?? [],
    tableRows: state.tableRows,
    resource: state.resource,
    profileHash: state.profile,
    redisSnapshot: state.redisSnapshot,
    rankMemberships: state.rankMemberships,
    friendRelationships: state.friendRelationships,
    friendRedisSnapshot: state.friendRedisSnapshot,
  };
  await writeFile(backupPath, jsonSafe(backup) ?? "{}", { encoding: "utf8", mode: 0o600, flag: "wx" });
  return backupId;
}

async function setTemporaryFreeze(connection: PoolConnection, state: Awaited<ReturnType<typeof loadResetState>>) {
  const original = state.character;
  const applied = Number(original.freezeState ?? 0) === 0;
  if (applied) {
    const [result] = await connection.execute(
      "UPDATE character SET freezeState = 1, freezeTime = DATE_ADD(NOW(), INTERVAL 15 MINUTE), freezeReason = ? WHERE uid = ? AND main = ? AND freezeState = 0",
      ["Player reset in progress", state.uid, state.serverId],
    );
    if (Number((result as Row).affectedRows) !== 1) throw new Error("Could not temporarily freeze the target character");
  }
  return {
    applied,
    freezeState: original.freezeState ?? 0,
    freezeTime: original.freezeTime ?? null,
    freezeReason: original.freezeReason ?? null,
  };
}

async function restoreOriginalFreeze(connection: PoolConnection, state: { serverId: number; uid: number }, freeze: Row) {
  await connection.execute(
    "UPDATE character SET freezeState = ?, freezeTime = ?, freezeReason = ? WHERE uid = ? AND main = ?",
    [freeze.freezeState, freeze.freezeTime, freeze.freezeReason, state.uid, state.serverId],
  );
}

async function restoreDatabaseSnapshot(connection: PoolConnection, state: Awaited<ReturnType<typeof loadResetState>>) {
  await connection.beginTransaction();
  try {
    for (const entry of state.plan) {
      await deleteOwnedRows(connection, entry.table, entry.ownerColumn, state.uid);
      for (const row of state.tableRows[entry.table] ?? []) {
        const columns = Object.keys(row);
        await connection.execute(insertSql(entry.table, columns), columns.map(column => row[column]));
      }
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

async function compareFriendRedis(redis: Redis, uid: number, before: Record<string, RedisDump>) {
  const keys = await scanPlayerKeys(redis, uid);
  const classified = classifyPlayerRedisKeys(keys, uid);
  if (classified.unknownKeys.length) return false;
  const after = await snapshotRedisKeys(redis, classified.preservedKeys);
  const beforeKeys = Object.keys(before).sort();
  const afterKeys = Object.keys(after).sort();
  if (JSON.stringify(beforeKeys) !== JSON.stringify(afterKeys)) return false;
  return beforeKeys.every(key => before[key]?.dump === after[key]?.dump);
}

function sameRows(left: Row[], right: Row[]) {
  return jsonSafe(left) === jsonSafe(right);
}

async function applyResetSql(connection: PoolConnection, state: Awaited<ReturnType<typeof loadResetState>>) {
  await updateOwnedRow(connection, "character", "uid", state.uid, state.characterValues);
  await updateOwnedRow(connection, "character_resource", "uid", state.uid, state.resourceValues);

  const rowsByTable = new Map<string, typeof state.initialRows>();
  for (const row of state.initialRows) {
    rowsByTable.set(row.table, [...(rowsByTable.get(row.table) ?? []), row]);
  }

  for (const entry of state.plan) {
    if (entry.strategy === "update" || entry.strategy === "special") continue;
    await deleteOwnedRows(connection, entry.table, entry.ownerColumn, state.uid);
    if (entry.strategy === "recreate") {
      const rows = rowsByTable.get(entry.table) ?? [];
      if (!rows.length) throw new Error("Missing initial rows for reset table " + entry.table);
      for (const row of rows) await insertRow(connection, row);
    }
  }

  await connection.execute(
    "UPDATE items_faceframe SET activateState = CASE WHEN typeId = ? THEN 1 ELSE 0 END WHERE ownerUid = ?",
    [state.defaults.faceFrame, state.uid],
  );
  await connection.execute(
    "UPDATE items_chatframe SET activateState = CASE WHEN typeId = ? THEN 1 ELSE 0 END WHERE ownerUid = ?",
    [state.defaults.chatFrame, state.uid],
  );
}

async function applyResetRedis(redis: Redis, state: Awaited<ReturnType<typeof loadResetState>>) {
  const pipeline = redis.pipeline();
  for (const key of state.classified.resetKeys) pipeline.del(key);
  pipeline.hset(state.profileKey, state.profileFields);
  if (PLAYER_INFO_RESET_FIELDS_TO_DELETE.length) {
    pipeline.hdel(state.profileKey, ...PLAYER_INFO_RESET_FIELDS_TO_DELETE);
  }
  const results = await pipeline.exec();
  if (results?.some(([error]) => error)) throw new Error("Redis rejected one or more player reset commands");
  await removeRankMemberships(redis, state.rankMemberships);
}

export async function executePlayerReset(input: {
  serverId: unknown;
  uid: unknown;
  confirmationUid: unknown;
  adminUsername: string;
  ip: string;
}) {
  const serverId = positiveId(input.serverId, "serverId");
  const uid = positiveId(input.uid, "uid");
  validatePlayerResetConfirmation(uid, input.confirmationUid);

  const connection = await getGameDatabase().getConnection();
  const redis = await ensurePlayerResetRedis();
  const lockKey = "Admin:PlayerReset:Lock:" + uid;
  const lockToken = randomUUID();
  let lockAcquired = false;
  let freeze: Row | undefined;
  let state: Awaited<ReturnType<typeof loadResetState>> | undefined;
  let transactionOpen = false;
  let redisMutated = false;
  let committed = false;
  let backupId = "";

  try {
    lockAcquired = (await redis.set(lockKey, lockToken, "EX", RESET_LOCK_SECONDS, "NX")) === "OK";
    if (!lockAcquired) throw createError({ statusCode: 409, statusMessage: "?????????????????????????????????????????" });

    const initialState = await loadResetState(connection, redis, serverId, uid, false);
    await connection.beginTransaction();
    transactionOpen = true;
    const [lockedRows] = await connection.execute(
      "SELECT freezeState, freezeTime, freezeReason FROM character WHERE uid = ? AND main = ? FOR UPDATE",
      [uid, serverId],
    );
    const lockedCharacter = (lockedRows as Row[])[0];
    if (!lockedCharacter) throw new Error("Target character disappeared before reset");
    freeze = await setTemporaryFreeze(connection, { ...initialState, character: lockedCharacter });
    await connection.commit();
    transactionOpen = false;

    const frozenProfile = await redis.hgetall("P:" + uid + ":I");
    const frozenOnlineScore = await redis.zscore("OLS:" + serverId, String(uid));
    assertPlayerOffline(frozenProfile, frozenOnlineScore, serverId);

    await connection.beginTransaction();
    transactionOpen = true;
    state = await loadResetState(connection, redis, serverId, uid, true, true);
    const originalCharacter = state.tableRows.character?.[0];
    if (!originalCharacter) throw new Error("Character backup row is missing");
    originalCharacter.freezeState = freeze.freezeState;
    originalCharacter.freezeTime = freeze.freezeTime;
    originalCharacter.freezeReason = freeze.freezeReason;

    backupId = await writeResetBackup(state, input.adminUsername);

    await applyResetSql(connection, state);
    redisMutated = true;
    await applyResetRedis(redis, state);

    const friendRowsAfter = await readFriendRows(connection, uid, true);
    if (!sameRows(state.friendRelationships, friendRowsAfter)) {
      throw new Error("Friend relationship records changed during reset; database transaction was rolled back");
    }
    if (!await compareFriendRedis(redis, uid, state.friendRedisSnapshot)) {
      throw new Error("Friend/Social Redis keys changed during reset; database transaction was rolled back");
    }

    await connection.commit();
    transactionOpen = false;
    committed = true;

    try {
      await recordOperationLog({
        username: input.adminUsername,
        ip: input.ip || "",
        type: "player-reset",
        content: "????????????? UID " + uid + " (" + String(state.character.charName) + ") ??????????? " + serverId
          + "; backup " + backupId
          + "; preserved friend relationships " + state.friendRelationships.length
          + "; preserved friend/social Redis keys " + Object.keys(state.friendRedisSnapshot).length
          + "; cleared ranking entries " + state.rankMemberships.length,
      });
    } catch (auditError) {
      await restoreDatabaseSnapshot(connection, state);
      await restoreRedisKeys(redis, state.redisSnapshot);
      await restoreRankMemberships(redis, uid, state.rankMemberships);
      redisMutated = false;
      committed = false;
      throw new Error("Reset was rolled back because the operation audit log could not be written: " + String(auditError));
    }

    let warning = "";
    try {
      await restoreOriginalFreeze(connection, { serverId, uid }, freeze);
    } catch (freezeError) {
      warning = "??????????????????? ????????????????????????????????????? ??????????????????????: " + String(freezeError);
    }

    return {
      success: true,
      serverId,
      uid,
      name: String(state.character.charName ?? ""),
      backupId,
      resetTableCount: state.plan.filter(entry => entry.strategy !== "special").length,
      friendRelationshipCount: state.friendRelationships.length,
      friendRedisKeyCount: Object.keys(state.friendRedisSnapshot).length,
      rankingEntriesCleared: state.rankMemberships.length,
      warning,
    };
  } catch (error) {
    if (transactionOpen) {
      try { await connection.rollback(); } catch { /* keep original failure */ }
    }
    if (redisMutated && state) {
      try {
        await restoreRedisKeys(redis, state.redisSnapshot);
        await restoreRankMemberships(redis, uid, state.rankMemberships);
      } catch (restoreError) {
        throw new Error("Reset failed and Redis rollback also failed. Keep the player frozen and restore from backup " + backupId + ": " + String(restoreError));
      }
    }
    if (committed && state) {
      try { await restoreDatabaseSnapshot(connection, state); } catch (restoreError) {
        throw new Error("Reset failed after commit and database rollback also failed. Keep the player frozen and restore from backup " + backupId + ": " + String(restoreError));
      }
    }
    if (freeze) {
      try { await restoreOriginalFreeze(connection, { serverId, uid }, freeze); } catch (freezeError) {
        throw new Error(String(error) + "; could not restore original freeze state: " + String(freezeError) + "; backup " + backupId);
      }
    }
    throw error;
  } finally {
    if (lockAcquired) {
      try {
        await redis.eval(
          "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
          1,
          lockKey,
          lockToken,
        );
      } catch { /* lock expires automatically */ }
    }
    connection.release();
  }
}
