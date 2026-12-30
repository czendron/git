// Daily copies of the database, kept next to it. Download one now and then to keep elsewhere.
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { dayKeys } from './dates.js';

const DAILY = /^loyalty-(\d{4}-\d{2}-\d{2})\.db$/;
// Made before a restore; kept a month in case the wrong file was chosen.
const BEFORE_RESTORE = /^before-restore-(\d+)\.db$/;
const MONTH = 30 * 24 * 60 * 60 * 1000;

function dropOldRestoreCopies(folder, now) {
  let names = [];
  try {
    names = readdirSync(folder);
  } catch {
    return;
  }
  for (const name of names) {
    const made = BEFORE_RESTORE.exec(name)?.[1];
    if (made && now - Number(made) > MONTH) rmSync(path.join(folder, name), { force: true });
  }
}

// The days that have a copy, newest first.
export function listBackups(folder) {
  try {
    return readdirSync(folder).map((name) => DAILY.exec(name)?.[1]).filter(Boolean).sort().reverse();
  } catch {
    return [];
  }
}

// Every copy that can be brought back: those made just before a restore, then the daily ones.
export function listCopies(folder) {
  let names = [];
  try {
    names = readdirSync(folder);
  } catch {
    return [];
  }
  const before = names.map((name) => BEFORE_RESTORE.exec(name)).filter(Boolean)
    .map(([file, made]) => ({ id: `antes-${made}`, file, made: Number(made) }))
    .sort((a, b) => b.made - a.made);
  return [...before, ...listBackups(folder).map((day) => ({ id: day, file: `loyalty-${day}.db`, day }))];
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
  dropOldRestoreCopies(folder, now);
  const today = dayKeys(timeZone)(now);
  if (listBackups(folder).includes(today)) return null;
  const file = saveCopy(db, folder, `loyalty-${today}.db`);
  for (const old of listBackups(folder).slice(keep)) rmSync(path.join(folder, `loyalty-${old}.db`), { force: true });
  return file;
}
