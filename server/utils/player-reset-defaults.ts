import { readFileSync } from "node:fs";
import { join } from "node:path";

type XmlClass = Record<string, string>;

export function parseIdSpaceClasses(xml: string): XmlClass[] {
  const rows: XmlClass[] = [];
  for (const match of xml.matchAll(/<class\b([^>]*)\/?>/gs)) {
    const attributes: XmlClass = {};
    for (const attribute of match[1].matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*=\s*"([^"]*)"/g)) {
      attributes[attribute[1]] = attribute[2]
        .replaceAll("&quot;", '"').replaceAll("&apos;", "'")
        .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
    }
    if (attributes.id !== undefined) rows.push(attributes);
  }
  return rows;
}

function requireClass(rows: XmlClass[], id: number, file: string) {
  const row = rows.find(item => Number(item.id) === id);
  if (!row) throw new Error("Missing class id " + id + " in " + file);
  return row;
}

function requireNumber(row: XmlClass, key: string, file: string) {
  const value = Number(row[key]);
  if (row[key] === undefined || row[key] === "" || !Number.isFinite(value)) {
    throw new Error("Missing or invalid " + key + " in " + file);
  }
  return value;
}

function comparableDate(value: string) {
  const match = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{1,2}):(\d{1,2})$/);
  if (!match) throw new Error("Invalid server/config date: " + value);
  const [y, m, d, h, n, s] = match.slice(1).map(Number);
  return y * 10000000000 + m * 100000000 + d * 1000000 + h * 10000 + n * 100 + s;
}

export function selectCurrentSchoolPeriod(periodRows: XmlClass[], serverNow: string) {
  const now = comparableDate(serverNow);
  for (const period of [...periodRows].sort((a, b) => Number(a.id) - Number(b.id))) {
    if (now >= comparableDate(period.StartTime ?? "") && now <= comparableDate(period.EndTime ?? "")) {
      return Number(period.id);
    }
  }
  return 1;
}

export function buildSchoolTaskDefaults(taskRows: XmlClass[], period: number) {
  return taskRows
    .filter(row => (row.Period ?? "").split("|").includes(String(period)))
    .map(row => ({
      taskId: requireNumber(row, "id", "SchoolTask.xml"),
      taskType: requireNumber(row, "TaskType", "SchoolTask.xml"),
    }))
    .sort((a, b) => a.taskId - b.taskId);
}

function parseTaskParameter(value: string | undefined, key: string) {
  if (!value) return 0;
  for (const part of value.split("||")) {
    const match = part.match(new RegExp("^" + key + ":(-?\\d+)$"));
    if (match) return Number(match[1]);
  }
  return 0;
}

export function loadPlayerResetDefaultsFromXml(xml: Record<string, string>, character: { job: number; sex: number }, serverNow: string) {
  const parse = (name: string) => parseIdSpaceClasses(xml[name] ?? "");
  const config = requireClass(parse("CharacterConfig"), 1, "CharacterConfig.xml");
  if ((config.InitItems ?? "").trim() || (config.InitHeros ?? "").trim()) {
    throw new Error("CharacterInitLibrary.InitItems/InitHeros is non-empty; reset needs additional record support");
  }
  const heroJob = requireClass(parse("HeroJob"), character.job, "HeroJob.xml");
  const heroJobId = requireNumber(heroJob, "Sex" + character.sex + "HeroId", "HeroJob.xml");
  const faceIconId = requireNumber(heroJob, "Sex" + character.sex + "FaceIcon", "HeroJob.xml");
  const heroCard = requireClass(parse("HeroCard"), heroJobId, "HeroCard.xml");
  const bag = requireClass(parse("BagConfig"), 1, "BagConfig.xml");
  const queueId = requireNumber(config, "FirstMainQueueNum", "CharacterConfig.xml");
  const queue = requireClass(parse("HeroMainQueue"), queueId, "HeroMainQueue.xml");
  const power = requireClass(parse("PowerConfig"), 1, "PowerConfig.xml");
  const taskId = requireNumber(config, "FirstTask", "CharacterConfig.xml");
  const task = requireClass(parse("Task"), taskId, "Task.xml");
  const resonance = requireClass(parse("WuhunResonanceConfig"), 1, "WuhunResonanceConfig.xml");
  const pushRows = parse("PushFigure");
  if (!pushRows.length) throw new Error("PushFigure.xml has no initial records");

  const taskIds = (power.TaskId ?? "").split("|").map(Number);
  const limits = (power.PowerLimit ?? "").split("|").map(Number);
  if (!taskIds.length || taskIds.length !== limits.length || limits.some(value => !Number.isFinite(value))) {
    throw new Error("PowerConfig.xml has inconsistent TaskId/PowerLimit values");
  }

  const counterValues: Record<string, number> = {};
  for (const counter of parse("Counter")) {
    if (counter.InitMax === "1") counterValues[counter.name] = requireNumber(counter, "MaxCount", "Counter.xml");
  }

  const schoolPeriod = selectCurrentSchoolPeriod(parse("SchoolTaskPeriod"), serverNow);
  const schoolTasks = buildSchoolTaskDefaults(parse("SchoolTask"), schoolPeriod);
  if (!schoolTasks.length) throw new Error("No SchoolTask records found for current period " + schoolPeriod);

  return {
    level: requireNumber(config, "Level", "CharacterConfig.xml"),
    heroId: requireNumber(config, "InitHeroId", "CharacterConfig.xml"),
    heroLevel: requireNumber(heroCard, "InitLevel", "HeroCard.xml"),
    heroState: 0,
    heroEquipIndex: 1,
    heroPos: 7,
    faceIconId,
    faceFrame: requireNumber(config, "FaceFrame", "CharacterConfig.xml"),
    chatFrame: requireNumber(config, "ChatFrame", "CharacterConfig.xml"),
    mapId: requireNumber(config, "MapId", "CharacterConfig.xml"),
    posX: requireNumber(config, "BeginPosX", "CharacterConfig.xml"),
    posY: requireNumber(config, "BeginPosY", "CharacterConfig.xml"),
    bagSpace: requireNumber(bag, "BagInitSpace", "BagConfig.xml"),
    powerLimit: Math.min(...limits),
    easyDifficulty: 0,
    firstTask: taskId,
    taskParamType: requireNumber(task, "MainType", "Task.xml"),
    taskParamNum: parseTaskParameter(task.ProgPrama, "num"),
    firstMainQueueNum: queueId,
    firstMainQueueName: queue.DefaultName ?? "",
    pushFigureId: Math.min(...pushRows.map(row => requireNumber(row, "id", "PushFigure.xml"))),
    pushFigureStatus: 0,
    wuhunGridCount: requireNumber(resonance, "ResonanceGridDefaultCount", "WuhunResonanceConfig.xml"),
    schoolPeriod,
    schoolTasks,
    counterValues,
    resourceDefaults: {
      exp: requireNumber(config, "Exp", "CharacterConfig.xml"),
      gold: requireNumber(config, "Gold", "CharacterConfig.xml"),
      diamond: requireNumber(config, "Diamond", "CharacterConfig.xml"),
      soulCrystal: requireNumber(config, "SoulCrystal", "CharacterConfig.xml"),
      soulPower: requireNumber(config, "SoulPower", "CharacterConfig.xml"),
      friendlyHeart: requireNumber(config, "FriendlyHeart", "CharacterConfig.xml"),
      arenaCoin: requireNumber(config, "ArenaCoin", "CharacterConfig.xml"),
      spaceTimePower: Math.min(...limits),
    },
  };
}

export function loadPlayerResetDefaults(dataDir: string, character: { job: number; sex: number }, serverNow: string) {
  const files: Record<string, string> = {
    CharacterConfig: "Character/CharacterConfig.xml",
    HeroJob: "Hero/HeroJob.xml",
    HeroCard: "Hero/HeroCard.xml",
    BagConfig: "Bag/BagConfig.xml",
    HeroMainQueue: "Hero/HeroMainQueue.xml",
    PowerConfig: "Story/PowerConfig.xml",
    Task: "Task/Task.xml",
    WuhunResonanceConfig: "Wuhun/WuhunResonanceConfig.xml",
    PushFigure: "PushFigure/PushFigure.xml",
    Counter: "Counter/Counter.xml",
    SchoolTaskPeriod: "School/SchoolTaskPeriod.xml",
    SchoolTask: "School/SchoolTask.xml",
  };
  const xml = Object.fromEntries(Object.entries(files).map(([key, relative]) => [
    key, readFileSync(join(dataDir, relative), "utf8"),
  ]));
  return loadPlayerResetDefaultsFromXml(xml, character, serverNow);
}
