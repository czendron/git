import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app.js';
import { dailyBackup } from './backup.js';
import { loadConfig } from './config.js';
import { openDb } from './db.js';

const config = loadConfig();
mkdirSync(config.dataDir, { recursive: true });
const db = openDb(path.join(config.dataDir, 'loyalty.db'));

function backup() {
  try {
    const file = dailyBackup(db, path.join(config.dataDir, 'backups'), {
      timeZone: config.timeZone, keep: config.backupKeep,
    });
    if (file) console.log(`Backup saved: ${file}`);
  } catch (error) {
    console.error('Backup failed:', error);
  }
}
backup();
const backupTimer = setInterval(backup, 60 * 60 * 1000);

const server = createApp({ config, db }).listen(config.port, (error) => {
  // Express hands a failed start to this same callback (a busy port, for one).
  if (error) {
    console.error(`Could not start on port ${config.port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Running on http://localhost:${config.port}`);
  console.log(`Admin: http://localhost:${config.port}/admin`);
  if (config.generatedPassword) console.log(`Temporary admin password: ${config.adminPassword}`);
});

// Hosts stop the process when they deploy a new version: finish requests, then close the database.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    clearInterval(backupTimer);
    server.close(() => {
      db.close();
      process.exit(0);
    });
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
