const entry = (table, ownerColumn, strategy = "delete") => ({ table, ownerColumn, strategy })

export const PLAYER_RESET_TABLES = [
  entry("character", "uid", "update"),
  entry("character_resource", "uid", "update"),
  entry("school_task", "uid", "recreate"),
  entry("action", "uid"),
  entry("activity", "uid", "recreate"),
  entry("activity_current", "pc_uid"),
  entry("activity_runaway_current", "pc_uid"),
  entry("activity_special_current", "pc_uid"),
  entry("answer_question", "uid", "recreate"),
  entry("arena", "uid", "recreate"),
  entry("camp", "pcUid", "recreate"),
  entry("camp_stars", "pc_uid", "recreate"),
  entry("canoe", "uid", "recreate"),
  entry("carnival_boss", "uid", "recreate"),
  entry("chapter", "uid", "recreate"),
  entry("character_extend", "uid"),
  entry("cross_battle", "uid", "recreate"),
  entry("cross_boss_counter", "uid", "recreate"),
  entry("cross_challenge", "uid", "recreate"),
  entry("devil_training", "uid"),
  entry("delegation", "pcUid", "recreate"),
  entry("domain_benediction", "uid", "recreate"),
  entry("dragon_boat", "uid", "recreate"),
  entry("draw", "uid", "recreate"),
  entry("drift_explore", "uid", "recreate"),
  entry("drift_explore_instance_progress", "uid"),
  entry("drift_explore_instance_task", "uid"),
  entry("drift_explore_task", "uid"),
  entry("dungeon", "uid"),
  entry("equipment", "ownerUid"),
  entry("equip_slot", "ownerUid", "recreate"),
  entry("game_counter", "uid", "recreate"),
  entry("game_counter_time", "uid", "recreate"),
  entry("game_level", "pc_uid"),
  entry("garden", "uid", "recreate"),
  entry("garden_instance_progress", "uid"),
  entry("garden_period", "uid"),
  entry("garden_rank_history", "uid"),
  entry("god_path", "uid"),
  entry("hero", "owner_uid", "recreate"),
  entry("hero_cross_pos", "uid"),
  entry("hero_god", "uid"),
  entry("hero_pos", "uid", "recreate"),
  entry("hero_travel", "uid"),
  entry("hidden_weapon", "ownerUid"),
  entry("hidden_weapon_instance_progress", "uid"),
  entry("hunting", "uid", "recreate"),
  entry("hunting_intrude", "uid"),
  entry("islandhigh", "uid", "recreate"),
  entry("islandhigh_instance_progress", "uid"),
  entry("island_challenge", "uid", "recreate"),
  entry("items", "ownerUid"),
  entry("items_chatframe", "ownerUid", "special"),
  entry("items_faceframe", "ownerUid", "special"),
  entry("items_fashion", "ownerUid"),
  entry("items_herofragment", "ownerUid"),
  entry("lucky_flip_card", "uid"),
  entry("main_battle_queue", "uid", "recreate"),
  entry("mid_autumn", "uid", "recreate"),
  entry("nine_test", "uid", "recreate"),
  entry("onhook", "uid", "recreate"),
  entry("pet", "ownerUid"),
  entry("pet_dungeon_queue", "uid"),
  entry("pet_egg", "ownerUid"),
  entry("pet_mount", "pc_uid"),
  entry("push_figure", "uid", "recreate"),
  entry("roulette", "uid", "recreate"),
  entry("school", "uid", "recreate"),
  entry("school_task_finish", "uid", "recreate"),
  entry("secret_area", "uid", "recreate"),
  entry("server_rank", "uid"),
  entry("shrekland", "uid", "recreate"),
  entry("shrekland_instance_progress", "uid"),
  entry("shrekland_legacy_archive", "uid"),
  entry("skill", "owner_uid"),
  entry("skill_queue", "owner_uid"),
  entry("soul_bone", "ownerUid"),
  entry("soul_ring", "ownerUid"),
  entry("space_time_hero", "uid"),
  entry("space_time_tower", "uid", "recreate"),
  entry("stone_wall", "uid"),
  entry("super_sales_instance_progress", "uid"),
  entry("task_current", "pc_uid", "recreate"),
  entry("task_finish_state", "uid", "recreate"),
  entry("task_passcard", "pc_uid"),
  entry("temp", "uid"),
  entry("theme_boss", "uid"),
  entry("theme_boss_instance_progress", "uid"),
  entry("theme_firework", "uid", "recreate"),
  entry("title", "ownerUid"),
  entry("tower", "uid", "recreate"),
  entry("treasure_flip_card", "uid"),
  entry("treasure_puzzle", "uid"),
  entry("trident", "uid", "recreate"),
  entry("warehouse_resource", "uid", "recreate"),
  entry("warehouse_soulring", "ownerUid"),
  entry("wish_lantern", "uid", "recreate"),
  entry("wish_pool", "uid", "recreate"),
  entry("wuhun_resonance", "owner_uid", "recreate"),
  entry("xuan_box", "uid", "recreate"),
  entry("xuan_box_instance_progress", "uid"),
  entry("xuan_box_legacy_archive", "uid"),
]

export const PLAYER_RESET_PRESERVED_TABLES = [
  "friend_relationship",
  "character_card_codes",
  "recharge",
  "recharge_history",
  "vmail_recharge_order",
  "webpay_recharge_rebate",
  "daily_recharge",
  "days_recharge",
  "email",
  "email_items",
  "gift_code_use",
  "gift_code_same_mode",
  "rank_reward",
  "passcard",
  "theme_pass",
  "shop",
  "shop_item",
  "recharge_gift",
  "carnival_recharge",
  "diamond_rebate",
  "divine_love",
  "divine_love_instance_purchase",
  "petty_gift",
  "cultivate_gift",
  "limit_time_gift",
  "timing_gift",
  "island_high_gift",
  "new_server_promotion",
  "carnival_mall",
  "welfare",
  "welfare_trigger",
  "hero_days_rewards",
  "shrek_invitation",
  "user_growth_churn_pred_user",
]

export const PLAYER_RESET_PRESERVED_RESOURCE_FIELDS = ["diamond", "friendlyHeart", "passcardExp"]

export const PLAYER_RESET_PRESERVED_COUNTER_FIELDS = [
  "GiveHeartCount",
  "TakeHeartCount",
  "GiveHeartCountBuy",
  "TakeHeartCountBuy",
]

const PLAYER_RESET_PRESERVED_COUNTER_TIME_TYPES = new Set([18, 19, 20, 21])

export const PLAYER_INFO_RESET_FIELDS_TO_DELETE = [
  "Defensive",
  "MaxBattlePower",
  "MaxHeroLevel",
  "ArenaPower",
  "ArenaDefensive",
  "ArenaDefPet",
  "CrossPower",
  "CrossDefensive",
  "CampBattleFightTime",
  "CampBattleCollectionTime",
  "Prestige",
  "CampBuildValue",
  "CrossChallengeScore",
  "CrossChallengeLevel",
  "CrossChallengePower",
  "CrossChallengeQueuePower",
  "HeroGod",
  "Research",
  "lastWorship",
  "worshiped1st",
  "worshiped2nd",
  "worshiped3rd",
]

const FRIEND_KEY_SUFFIXES = new Set([
  "Ch",
  "GI",
  "BL",
  "LkS",
  "Ph",
  "GiR",
  "Br:L",
  "BrInvL",
  "VI",
  "VL",
])

function normalizeBoolean(value) {
  const text = String(value ?? "").trim().toLowerCase()
  if (["0", "false", "no", "offline"].includes(text)) return false
  if (["1", "true", "yes", "online"].includes(text)) return true
  return null
}

export function getPlayerResetTablePlan(schema) {
  for (const table of PLAYER_RESET_PRESERVED_TABLES) {
    const columns = schema?.[table] ?? schema?.[table.toLowerCase()]
    if (!Array.isArray(columns)) {
      throw new Error("Missing preserved player reset schema table: " + table)
    }
  }
  return PLAYER_RESET_TABLES.map((entry) => {
    const columns = schema?.[entry.table] ?? schema?.[entry.table.toLowerCase()]
    if (!Array.isArray(columns)) {
      throw new Error("Missing player reset schema table: " + entry.table)
    }
    const found = columns.some((column) => String(column).toLowerCase() === entry.ownerColumn.toLowerCase())
    if (!found) {
      throw new Error("Missing owner column " + entry.ownerColumn + " on reset table " + entry.table)
    }
    return { ...entry }
  })
}

export function validatePlayerResetRows(rows, schema) {
  const plan = new Map(getPlayerResetTablePlan(schema).map(entry => [entry.table, entry]))
  for (const row of rows ?? []) {
    const entry = plan.get(row.table)
    if (!entry || entry.strategy !== "recreate") {
      throw new Error("Initial row is not allowed by reset manifest: " + row.table)
    }
    if (!Array.isArray(row.columns) || !Array.isArray(row.values) || row.columns.length !== row.values.length) {
      throw new Error("Invalid initial row shape for " + row.table)
    }
    const available = new Set((schema[row.table] ?? []).map(column => String(column).toLowerCase()))
    const seen = new Set()
    for (const column of row.columns) {
      const normalized = String(column).toLowerCase()
      if (seen.has(normalized) || !available.has(normalized)) {
        throw new Error("Invalid initial column " + column + " on " + row.table)
      }
      seen.add(normalized)
    }
  }
  return true
}

export function classifyPlayerRedisKeys(keys, uid) {
  const prefix = "P:" + String(uid) + ":"
  const result = { profileKeys: [], resetKeys: [], preservedKeys: [], unknownKeys: [] }

  for (const key of keys ?? []) {
    if (key === prefix + "I") {
      result.profileKeys.push(key)
      continue
    }

    if (
      key === prefix + "IBK" ||
      key === prefix + "HU" ||
      new RegExp("^" + prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "H:[0-9]+:AB$").test(key) ||
      key === "Ba:Gr:P:" + uid + ":I" ||
      key === "CC:Gr:P:" + uid + ":I" ||
      new RegExp("^Ba:Bak:[^:]+:P:" + uid + ":I$").test(key)
    ) {
      result.resetKeys.push(key)
      continue
    }

    if (key.startsWith(prefix)) {
      const suffix = key.slice(prefix.length)
      if (suffix.startsWith("Fr") || FRIEND_KEY_SUFFIXES.has(suffix)) {
        result.preservedKeys.push(key)
      } else {
        result.unknownKeys.push(key)
      }
    }
  }

  return result
}

export function assertPlayerOffline(playerInfo, onlineScore, serverId) {
  if (!playerInfo || playerInfo.IsOnline === undefined || playerInfo.IsOnline === null) {
    throw new Error("Redis online state is unknown; reset is blocked")
  }

  const online = normalizeBoolean(playerInfo.IsOnline)
  if (online !== false) {
    throw new Error("Player is online or Redis online state is unknown")
  }

  if (playerInfo.MainId === undefined || playerInfo.MainId === null || String(playerInfo.MainId).trim() === "") {
    throw new Error("Redis MainId is unknown; reset is blocked")
  }
  if (Number(playerInfo.MainId) !== Number(serverId)) {
    throw new Error("Player Redis MainId does not match the selected server")
  }

  if (onlineScore !== null && onlineScore !== undefined && String(onlineScore).trim() !== "") {
    throw new Error("Player still exists in the server online sorted set")
  }

  return true
}

export function buildCharacterResetValues(defaults, now) {
  return {
    level: Number(defaults.level),
    hero: Number(defaults.heroId),
    camp: 0,
    fashionId: 0,
    faceIcon: Number(defaults.faceIconId),
    showFaceJpg: 0,
    follower: 0,
    mapId: Number(defaults.mapId),
    posX: Number(defaults.posX),
    posY: Number(defaults.posY),
    bagSpace: Number(defaults.bagSpace),
    shipStep: 0,
    guideId: 0,
    taskId: 0,
    branchTaskIds: "",
    mainLine: 0,
    lastRefreshTime: now,
    lastPhyRecoveryTime: now,
    lastLevelUpTime: now,
    lastOfflineTime: now,
    receiveOfflineCount: 0,
    offlineMinutes: 0,
    battlePower: 0,
    hisPrestige: 0,
    integralBossLastTime: now,
    powerLimit: Number(defaults.powerLimit),
    powerRecoryLastTime: now,
    benefitDungeon: "",
    acroessOceanDiff: Number(defaults.easyDifficulty),
    resonanceLevel: 0,
    godType: 0,
    cumulateDays: 0,
    cumulateOnlineTime: 0,
  }
}

export function buildPlayerInfoResetFields(identity, defaults, original = {}) {
  const fields = {
    Uid: String(identity.uid),
    Name: String(identity.name),
    MainId: String(original.MainId ?? identity.main),
    Sex: String(identity.sex),
    Job: String(identity.job),
    CurTitle: "0",
    Icon: String(defaults.faceIconId),
    ShowDIYIcon: "0",
    IconFrame: String(defaults.faceFrame),
    HeroId: String(defaults.heroId),
    IsOnline: "0",
    LastLogoutTime: String(original.LastLogoutTime ?? "0"),
    CampId: "0",
    HistoryPrestige: "0",
    CampLastRewardPeriod: "0",
    Level: String(defaults.level),
    BattlePower: "0",
    ArenaLevel: "1",
    ArenaScore: "0",
    CrossLevel: "1",
    CrossStar: "0",
    GodType: "0",
  }

  if (original.registerId !== undefined && original.registerId !== null) {
    fields.registerId = String(original.registerId)
  }

  return fields
}

export function buildCharacterResourceResetValues(currencyNames, defaults, current = {}) {
  const preserved = new Set(PLAYER_RESET_PRESERVED_RESOURCE_FIELDS)
  const values = {}
  for (const name of currencyNames) {
    if (preserved.has(name)) {
      values[name] = Number(current[name] ?? defaults[name] ?? 0)
    } else {
      values[name] = Number(defaults[name] ?? 0)
    }
  }
  return values
}

export function buildGameCounterResetValues(defaults = {}, current = {}) {
  const values = { ...defaults }
  for (const field of PLAYER_RESET_PRESERVED_COUNTER_FIELDS) {
    const value = current[field] ?? defaults[field] ?? 0
    const number = Number(value)
    if (!Number.isSafeInteger(number) || number < 0) {
      throw new Error("Invalid preserved friend counter: " + field)
    }
    values[field] = number
  }
  return values
}

export function preserveFriendCounterTimes(value) {
  const text = String(value ?? "").trim()
  if (!text) return ""
  const preserved = []
  for (const entry of text.split("|")) {
    if (!entry) continue
    const parts = entry.split(":")
    if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1])) {
      throw new Error("Invalid game_counter_time entry; reset is blocked")
    }
    const type = Number(parts[0])
    if (PLAYER_RESET_PRESERVED_COUNTER_TIME_TYPES.has(type)) {
      preserved.push(type + ":" + parts[1])
    }
  }
  return preserved.join("|")
}

export function buildInitialPlayerRows(uid, defaults, now, unixSeconds, current = {}) {
  const rows = []
  const add = (table, columns, values) => rows.push({ table, columns, values })

  add("hero", ["owner_uid", "hero_id", "equip_index", "state", "level", "title_level", "strength", "physical", "agility", "outburst", "awaken_level"], [
    uid, defaults.heroId, defaults.heroEquipIndex, defaults.heroState, defaults.heroLevel, 0, 0, 0, 0, 0, -1,
  ])
  add("equip_slot", ["ownerUid", "heroId"], [uid, defaults.heroId])
  add("hero_pos", ["uid", "hero", "posId"], [uid, defaults.heroId, defaults.heroPos])
  add("camp", ["pcUid"], [uid])
  add("camp_stars", ["pc_uid"], [uid])
  add("delegation", ["pcUid"], [uid])
  add("arena", ["uid"], [uid])
  add("cross_battle", ["uid"], [uid])
  add("cross_boss_counter", ["uid"], [uid])
  add("secret_area", ["uid"], [uid])
  add("draw", ["uid"], [uid])
  add("chapter", ["uid", "chapterId"], [uid, 1])
  add("wish_pool", ["uid"], [uid])
  add("tower", ["uid", "nodeId"], [uid, 0])
  add("onhook", ["uid", "tireId", "lastRewardTime", "lastLookTime", "lastRandomTime"], [uid, 0, now, 0, 0])
  add("push_figure", ["uid", "id", "status"], [uid, defaults.pushFigureId, defaults.pushFigureStatus])
  add("hunting", ["uid", "research"], [uid, 0])

  for (let grid = 1; grid <= Number(defaults.wuhunGridCount); grid += 1) {
    add("wuhun_resonance", ["owner_uid", "grid_index"], [uid, grid])
  }

  for (const table of [
    "task_finish_state",
    "activity",
    "garden",
    "islandhigh",
    "trident",
    "dragon_boat",
    "carnival_boss",
    "roulette",
    "canoe",
    "mid_autumn",
    "theme_firework",
    "cross_challenge",
    "nine_test",
    "warehouse_resource",
    "school",
    "school_task_finish",
    "answer_question",
    "shrekland",
    "space_time_tower",
    "domain_benediction",
    "drift_explore",
    "xuan_box",
    "wish_lantern",
  ]) {
    add(table, ["uid"], [uid])
  }

  if (!Array.isArray(defaults.schoolTasks)) {
    throw new Error("Current SchoolTask defaults are unavailable; reset is blocked")
  }
  for (const task of defaults.schoolTasks) {
    add("school_task", ["uid", "taskId", "taskType"], [uid, Number(task.taskId), Number(task.taskType)])
  }

  add("island_challenge", ["uid", "nodeId"], [uid, 0])
  add("main_battle_queue", ["uid", "queueNum", "queueName", "battleState"], [
    uid, defaults.firstMainQueueNum, defaults.firstMainQueueName, 1,
  ])

  const counterEntries = Object.entries(buildGameCounterResetValues(defaults.counterValues ?? {}, current.counters ?? {}))
  add("game_counter", ["uid", ...counterEntries.map(([name]) => name)], [uid, ...counterEntries.map(([, value]) => Number(value))])
  add("game_counter_time", ["uid", "CounterTimeList"], [uid, preserveFriendCounterTimes(current.counterTimeList)])
  add("task_current", ["pc_uid", "task_id", "param_type", "param_num", "cur_num", "time"], [
    uid, defaults.firstTask, defaults.taskParamType, defaults.taskParamNum, 0, unixSeconds,
  ])

  return rows
}

export function validatePlayerResetConfirmation(targetUid, confirmationUid) {
  if (String(targetUid) !== String(confirmationUid ?? "").trim()) {
    throw new Error("Type the exact target UID to confirm the reset")
  }
  return true
}
