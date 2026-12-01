const IORedis = require('ioredis');

// REDIS_URL (e.g. Render Key Value: redis://red-xxxx:6379) wins; otherwise local Docker Redis.
const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

// BullMQ needs maxRetriesPerRequest: null on the connections it blocks on.
// Each Queue/Worker gets its own connection.
function createConnection() {
  return new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
}

module.exports = { createConnection, REDIS_URL };
