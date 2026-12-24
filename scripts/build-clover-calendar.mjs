#!/usr/bin/env node
// Writes the clover checker's reminder files to /calendar/. Run: node scripts/build-clover-calendar.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allReminders, reminderFile, buildReminderIcs } from '../clover-windows.js';

export const STAMP = new Date(Date.UTC(2026, 11, 24)); // fixed, so re-running gives identical files
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(path.join(root, 'calendar'), { recursive: true });
  const all = allReminders();
  all.forEach((rem) => fs.writeFileSync(path.join(root, reminderFile(rem)), buildReminderIcs(rem, STAMP)));
  console.log('Wrote ' + all.length + ' calendar files.');
}
