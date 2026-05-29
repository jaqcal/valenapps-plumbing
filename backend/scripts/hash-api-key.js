const crypto = require('crypto');
const key = process.argv[2];
if (!key || key.length < 24) {
  console.error('Usage: npm run hash:key -- your-long-random-api-key');
  console.error('Use a random value of at least 24 characters.');
  process.exit(1);
}
console.log(crypto.createHash('sha256').update(key).digest('hex'));
