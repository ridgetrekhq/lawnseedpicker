// Tests for the clover checker's calendar reminder. Run: node --test scripts/clover-reminder.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cloverWindow, reminderFor, reminderNote, buildReminderIcs, googleCalendarUrl, reminderFile, allReminders } from '../clover-windows.js';
import { STAMP } from './build-clover-calendar.mjs';

const day = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const rem = (area, on) => reminderFor(cloverWindow(area, day(on)), day(on));

test('next window date by area', () => {
  const cases = [
    ['North Carolina', '2026-12-22', '2027-09-15'], ['North Carolina', '2027-09-14', '2027-09-15'],
    ['North Carolina', '2027-10-16', '2028-09-15'], ['North Carolina', '2027-02-10', '2027-09-15'],
    ['Oklahoma', '2026-12-22', '2027-02-15'], ['Oklahoma', '2027-05-10', '2027-09-15'],
    ['New Hampshire', '2027-04-01', '2027-08-15'], ['Kentucky', '2026-12-22', '2027-07-01'],
    ['Maryland', '2026-12-22', '2027-08-15'], ['Michigan', '2027-11-01', '2028-08-15'],
    ['Illinois (north)', '2027-09-10', '2028-03-01'],
  ];
  for (const [area, on, want] of cases) assert.equal(iso(rem(area, on).date), want, area + ' ' + on);
});

// Checked by group, so this also passes before the two states are in the checker's GROUPS.
test('Missouri and Wyoming: right date, quiet while the season runs', () => {
  const at = (group, on) => reminderFor({ group, verdict: 'no_dates' }, day(on));
  for (const [g, on, want] of [['wy', '2027-01-05', '2027-03-15'], ['wy', '2027-06-01', '2028-03-15'],
    ['mo', '2027-01-05', '2027-03-01'], ['mo', '2027-05-01', '2027-08-15'], ['mo', '2027-10-01', '2028-03-01']]) assert.equal(iso(at(g, on).date), want, g + ' ' + on);
  for (const [g, on] of [['wy', '2027-04-20'], ['wy', '2027-05-31'], ['mo', '2027-03-01'], ['mo', '2027-04-30'], ['mo', '2027-08-15'], ['mo', '2027-09-30']]) assert.equal(at(g, on), null, g + ' ' + on);
  assert.match(reminderNote(at('wy', '2027-01-05')), /40°F, so check your forecast first.*date is ours/);
});

test('no reminder while the window is open, or where the source gives nothing to date', () => {
  for (const [area, on] of [['North Carolina', '2027-09-20'], ['Oklahoma', '2027-03-05'], ['New Hampshire', '2027-09-05'],
    ['Maryland', '2027-08-01'], ['Michigan', '2027-09-01'], ['Kentucky', '2027-07-04'], ['Illinois (north)', '2027-05-01'],
    ['Virginia', '2027-01-05'], ['Oregon', '2027-01-05'], ['Iowa', '2027-01-05'], ['Minnesota', '2027-01-05'],
    ['Vermont', '2027-01-05'], ['Massachusetts', '2027-01-05'], ['Texas', '2027-01-05']]) {
    assert.equal(rem(area, on), null, area + ' ' + on);
  }
});

test('the week-before event is dropped when it has passed', () => {
  assert.equal(rem('North Carolina', '2027-09-01').events.length, 2);
  assert.equal(rem('North Carolina', '2027-09-10').events.length, 1);
});

test('a day we picked is labelled as ours; a printed date is not', () => {
  assert.match(reminderNote(rem('Maryland', '2026-12-22')), /reminder date is ours/);
  assert.doesNotMatch(reminderNote(rem('North Carolina', '2026-12-22')), /ours/);
});

test('Google Calendar link carries the earlier day and names the sowing day', () => {
  const u = new URL(googleCalendarUrl(rem('North Carolina', '2026-12-22')));
  assert.equal(u.searchParams.get('dates'), '20270908/20270909');
  assert.equal(u.searchParams.get('text'), 'Clover: sowing time starts about September 15');
  assert.match(u.searchParams.get('details'), /utm_content=clover-google#checker$/);
  const late = new URL(googleCalendarUrl(rem('North Carolina', '2027-09-12')));
  assert.equal(late.searchParams.get('dates'), '20270915/20270916');
});

test('calendar file is well formed', () => {
  const ics = buildReminderIcs(rem('Oklahoma', '2026-12-22'), new Date(Date.UTC(2026, 11, 23, 2, 0, 0)));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics, /DTSTART;VALUE=DATE:20270208\r\nDTEND;VALUE=DATE:20270209/);
  assert.match(ics, /DTSTAMP:20261223T020000Z/);
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  const flat = ics.replace(/\r\n /g, '');
  assert.match(flat, /mid-February through early April\\, and say/);
  assert.doesNotMatch(flat, /amazon|zip=/i);
});

test('every reminder has an up-to-date file in /calendar/, and no strays', () => {
  const dir = new URL('../calendar/', import.meta.url);
  const all = allReminders();
  for (const r of all) {
    assert.equal(fs.readFileSync(new URL('..' + reminderFile(r), import.meta.url), 'utf8'), buildReminderIcs(r, STAMP), reminderFile(r));
  }
  assert.equal(fs.readdirSync(dir).length, all.length);
});

test('the file never holds an entry that has already passed', () => {
  assert.match(reminderFile(rem('North Carolina', '2027-09-07')), /20270915\.ics$/);
  assert.match(reminderFile(rem('North Carolina', '2027-09-08')), /20270915-day\.ics$/);
});

test('the checker links to a file that exists, and falls back after the last year', () => {
  for (const [area, on] of [['Maryland', '2026-12-23'], ['Oklahoma', '2027-05-10'], ['Kentucky', '2027-08-01'], ['Illinois (north)', '2028-10-01']]) {
    assert.ok(fs.existsSync(new URL('..' + reminderFile(rem(area, on)), import.meta.url)), area + ' ' + on);
  }
  assert.equal(reminderFile(rem('Maryland', '2029-12-01')), null);
});
