import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDb } from './db.js';

const config = loadConfig();
mkdirSync(config.dataDir, { recursive: true });
const db = openDb(path.join(config.dataDir, 'loyalty.db'));

createApp({ config, db }).listen(config.port, () => {
  console.log(`Running on http://localhost:${config.port}`);
  console.log(`Admin: http://localhost:${config.port}/admin`);
  if (config.generatedPassword) console.log(`Temporary admin password: ${config.adminPassword}`);
});
