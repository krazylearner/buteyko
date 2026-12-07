// Phase 4: load verified, dated platform limits.
//
// Platform rules change. Each platform limit file records when it was last checked and
// the exact source URLs, so the checker can enforce numbers instead of guessing and can
// warn when the file is stale. Do not add a platform here without verifying its docs.

const fs = require('fs');
const path = require('path');

const PLATFORMS_DIR = path.join(__dirname, '..', 'data', 'platforms');

function loadPlatformConfig(platform) {
  const file = path.join(PLATFORMS_DIR, `${platform}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

module.exports = { loadPlatformConfig, PLATFORMS_DIR };
