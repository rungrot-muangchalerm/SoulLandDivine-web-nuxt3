import Redis from "ioredis";

let gameRedis: Redis | undefined;

export function getPlayerResetRedis() {
  const config = useRuntimeConfig();
  gameRedis ??= new Redis({
    host: config.gameRedisHost,
    port: Number(config.gameRedisPort),
    password: config.gameRedisPassword || undefined,
    db: 10,
    lazyConnect: true,
    connectTimeout: 3000,
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
  });
  return gameRedis;
}

export async function ensurePlayerResetRedis() {
  const redis = getPlayerResetRedis();
  if (redis.status === "wait") await redis.connect();
  const response = await redis.ping();
  if (response !== "PONG") throw new Error("Game Redis DB 10 did not respond to PING");
  return redis;
}
