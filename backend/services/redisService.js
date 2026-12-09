import { createClient } from "redis";

const prefix = process.env.REDIS_KEY_PREFIX || "nexbrief:";
let client = null;
let connecting = null;
let disabledUntil = 0;

function configured() {
  return Boolean(process.env.REDIS_URL);
}

function markUnavailable(error) {
  disabledUntil = Date.now() + 30_000;
  connecting = null;
  if (client) {
    client.removeAllListeners();
    client = null;
  }
  if (process.env.NODE_ENV !== "test") {
    console.warn(`Redis unavailable; using local fallback (${error?.message || "connection failed"}).`);
  }
}

export async function getRedisClient() {
  if (!configured() || Date.now() < disabledUntil) return null;
  if (client?.isReady) return client;
  if (connecting) return connecting;

  client = createClient({ url: process.env.REDIS_URL });
  client.on("error", (error) => markUnavailable(error));
  connecting = client.connect()
    .then(() => client)
    .catch((error) => {
      markUnavailable(error);
      return null;
    });
  return connecting;
}

export async function redisRateLimit(key, max, windowMs) {
  const redis = await getRedisClient();
  if (!redis) return null;

  const bucket = Math.floor(Date.now() / windowMs);
  const redisKey = `${prefix}ratelimit:${key}:${bucket}`;
  try {
    const count = await redis.incr(redisKey);
    if (count === 1) await redis.expire(redisKey, Math.max(1, Math.ceil(windowMs / 1000)));
    return {
      allowed: count <= max,
      remaining: Math.max(0, max - count),
      retryAfter: Math.max(1, Math.ceil(((bucket + 1) * windowMs - Date.now()) / 1000)),
    };
  } catch (error) {
    markUnavailable(error);
    return null;
  }
}

export async function redisGetJson(key) {
  const redis = await getRedisClient();
  if (!redis) return null;
  try {
    const value = await redis.get(`${prefix}${key}`);
    return value ? JSON.parse(value) : null;
  } catch (error) {
    markUnavailable(error);
    return null;
  }
}

export async function redisSetJson(key, value, ttlSeconds = 60) {
  const redis = await getRedisClient();
  if (!redis) return false;
  try {
    await redis.set(`${prefix}${key}`, JSON.stringify(value), { EX: ttlSeconds });
    return true;
  } catch (error) {
    markUnavailable(error);
    return false;
  }
}

export async function closeRedis() {
  if (client?.isOpen) await client.quit();
  client = null;
  connecting = null;
}

export function redisConfigured() {
  return configured();
}
