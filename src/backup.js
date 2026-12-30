// Daily copies of the database, kept next to it. Download one now and then to keep elsewhere.
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { dayKeys } from './dates.js';

const DAILY = /^loyalty-(\d{4}-\d{2}-\d{2})\.db$/;

// The days that have a copy, newest first.
export function listBackups(folder) {
  try {
    return readdirSync(folder).map((name) => DAILY.exec(name)?.[1]).filter(Boolean).sort().reverse();
  } catch {
    return [];
  }
}

// Writes a copy under the given name. A half-written file never takes its place.
export function saveCopy(db, folder, name) {
  mkdirSync(folder, { recursive: true });
  const file = path.join(folder, name);
  const partial = `${file}.partial`;
  rmSync(partial, { force: true });
  db.snapshot(partial);
  renameSync(partial, file);
  return file;
}

// Makes today's copy if there is none yet and deletes the ones past "keep".
export function dailyBackup(db, folder, { timeZone, keep = 14, now = Date.now() }) {
  const today = dayKeys(timeZone)(now);
  if (listBackups(folder).includes(today)) return null;
  const file = saveCopy(db, folder, `loyalty-${today}.db`);
  for (const old of listBackups(folder).slice(keep)) rmSync(path.join(folder, `loyalty-${old}.db`), { force: true });
  return file;
}
