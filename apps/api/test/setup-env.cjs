const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
process.env.NODE_ENV = 'test';
process.env.DATA_DIR = path.join(os.tmpdir(), `cmul-life-e2e-${process.pid}`);
process.env.SEED_DEMO_PLAYERS = 'true';
process.env.JWT_ACCESS_SECRET = 'e2e-access-secret';
process.env.JWT_REFRESH_SECRET = 'e2e-refresh-secret';
process.env.ADMIN_EMAIL = 'admin@cmul.life';
process.env.ADMIN_PASSWORD = 'AdminLife2026!';
try {
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
} catch {}
