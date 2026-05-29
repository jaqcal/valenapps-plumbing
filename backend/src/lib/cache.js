const Redis = require('ioredis');
const { config } = require('./config');
const { logger } = require('./logger');

let redis = null;
const memory = new Map();

if (config.REDIS_URL) {
  redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 2 });
  redis.on('error', (err) => logger.warn({ err }, 'Redis cache unavailable; API will continue without Redis'));
}

async function getCache(key) {
  try {
    if (redis) {
      const value = await redis.get(key);
      return value ? JSON.parse(value) : null;
    }
    const item = memory.get(key);
    if (!item || Date.now() > item.expiresAt) return null;
    return item.value;
  } catch (err) {
    logger.warn({ err, key }, 'Cache read failed');
    return null;
  }
}

async function setCache(key, value, ttlSeconds = config.CACHE_TTL_SECONDS) {
  try {
    if (redis) return redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  } catch (err) {
    logger.warn({ err, key }, 'Cache write failed');
  }
}

async function deleteCacheByPrefix(prefix) {
  try {
    if (redis) {
      const stream = redis.scanStream({ match: `${prefix}*`, count: 100 });
      stream.on('data', (keys) => { if (keys.length) redis.del(keys); });
      return;
    }
    for (const key of memory.keys()) if (key.startsWith(prefix)) memory.delete(key);
  } catch (err) {
    logger.warn({ err, prefix }, 'Cache invalidation failed');
  }
}

module.exports = { redis, getCache, setCache, deleteCacheByPrefix };
