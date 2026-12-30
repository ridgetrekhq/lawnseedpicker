// Clover planting-window logic for /when-to-plant-clover.
//
// Every window below is quoted from a saved extension or research source
// (Lawn Data/Sources; quotes, files and pages in the Project doc
// claude/Checker_Prep_Windows_Table_Draft_2026-11-08.md). Rules:
//   - one source per area, never averaged;
//   - a yes/no about today only where the source prints dates or says so;
//   - pasture, cover-crop and bee-lawn sources only as labelled secondary notes.
// Area names are the `area` strings from picker/src/data/zipZones.js (read-only).

const GROUPS = {
  'Maryland': 'md_de_dc',
  'Delaware': 'md_de_dc',
  'Washington, D.C.': 'md_de_dc',
  'North Carolina': 'nc',
  'Kentucky': 'ky',
  'Minnesota': 'mn',
  'Iowa': 'ia',
  'Vermont': 'vt',
  'Massachusetts': 'ma',
  'Michigan': 'mi',
  'Virginia': 'va',
  'Illinois (north)': 'il',
  'Illinois (central & south)': 'il',
  'Oklahoma': 'ok',
  'New Hampshire': 'nh',
  'Oregon': 'or',
};

const LINKS = {
  frost: '<a href="/frost-seeding-clover">frost seeding clover</a>',
  dormant: '<a href="/dormant-seeding">dormant seeding</a>',
  overseed: '<a href="/overseeding-with-clover">how to overseed clover</a>',
};

// Result-panel links (plan row 4, v26.3 "checker result panel", built 11/20/26).
// The links follow the verdict:
//   sow now (NC open; MD Jul-Oct; KY Apr and Jul) -> Miniclover + tall fescue blend
//   frost seeding now (NC February)               -> Miniclover + hand spreader
//   sow now (OK mid-Sep-Oct and mid-Feb-early Apr; IL early spring-late summer)
//                                                 -> Miniclover + tall fescue blend (dataset v3, Dec 2026)
//   sow now (NH mid-Aug to early Sep)            -> Miniclover + tall fescue blend (dataset v4, Dec 2026)
//   season only, no dates (MN, MI, VA, IA, OR; NH early spring)        -> neutral lead + Miniclover + tall fescue blend
//                                                    (Jon, 11/27/26, option A)
//   window closed                                  -> the frost / dormant seeding guides
//   no sourced window for the area                -> the grass seed calculator
// Every Amazon link uses the checker's own tracking ID, so checker orders can be
// read apart from the rest of the site. ASINs are the ones already live on the
// site: Miniclover (frost page, calculator), Blue Resilience (calculator card),
// EarthWay bag spreader (frost page "what you need" box).
export const CHECKER_TAG = 'lspchecker-20';

export const PRODUCTS = {
  miniclover: { asin: 'B00E255LIU', text: 'Outsidepride Miniclover seed on Amazon' },
  tf_blend: { asin: 'B0DD2KNLPD', text: 'Twin City Seed Blue Resilience tall fescue and bluegrass blend on Amazon' },
  spreader: { asin: 'B000XS3EHA', text: 'EarthWay hand-operated bag spreader on Amazon' },
};

export function amazonUrl(asin) {
  return 'https://www.amazon.com/dp/' + asin + '?tag=' + CHECKER_TAG;
}

const SOW_NOW = ['open', 'in_season'];

export function panelFor(r) {
  if (r.group === 'none' || r.verdict === 'no_window') {
    return {
      kind: 'picker',
      lead: 'No sourced clover window here, but the grass seed calculator can still match seed to your ZIP, sun and use.',
      picker: { href: '/picker/', text: 'Open the grass seed calculator' },
    };
  }
  if (SOW_NOW.indexOf(r.verdict) !== -1) {
    return {
      kind: 'buy',
      lead: 'Ready to sow?',
      items: [
        { id: 'miniclover', note: '' },
        { id: 'tf_blend', note: 'Seeding the grass at the same time? ' },
      ],
    };
  }
  if (r.verdict === 'no_dates') {
    return {
      kind: 'buy',
      lead: 'Your source gives a season, not dates. When your season comes, here’s what to sow:',
      items: [
        { id: 'miniclover', note: '' },
        { id: 'tf_blend', note: 'Seeding the grass at the same time? ' },
      ],
    };
  }
  if (r.verdict === 'frost') {
    return {
      kind: 'buy',
      lead: 'Frost seeding this month? You need the seed and a way to spread it.',
      items: [
        { id: 'miniclover', note: '' },
        { id: 'spreader', note: 'A hand-held spreader: ' },
      ],
    };
  }
  return {
    kind: 'route',
    lead: 'Not a sowing time here today. Read up on the two off-season routes before you buy seed:',
    guides: [
      { slug: 'frost-seeding-clover', text: 'Frost seeding clover' },
      { slug: 'dormant-seeding', text: 'Dormant seeding' },
    ],
  };
}

const NO_WINDOW =
  'No lawn-specific extension window for your area. None of the extension sources we’ve found publishes a clover sowing window for lawns here, so we won’t guess one.';

export function groupFor(area) {
  return GROUPS[area] || 'none';
}

// Month/day as a sortable number, e.g. Sept 15 -> 915.
function md(date) {
  return (date.getMonth() + 1) * 100 + date.getDate();
}

export function cloverWindow(area, now) {
  const group = groupFor(area);
  const x = md(now);
  const m = now.getMonth() + 1;
  const r = { group, verdict: 'no_window', title: 'Your clover window', areaLine: 'Your area: ' + area, secondary: [] };

  if (group === 'md_de_dc') {
    r.headline = {
      label: 'Lawn',
      text: 'University of Maryland Extension (Mid-Atlantic): the preferred time to seed a tall fescue and microclover lawn is late summer to early fall.',
    };
    if (m >= 11) {
      r.verdict = 'too_late';
      r.verdictText = 'Probably too late for this fall. Asked in early November, Maryland’s extension horticulturists said it was “probably too late, yes.”';
      r.next = 'Next: late summer to early fall. Over winter, read about ' + LINKS.frost + ' and ' + LINKS.dormant + ' (neither is written for Maryland lawns).';
    } else if (m <= 6) {
      r.verdict = 'not_yet';
      r.verdictText = 'Not the preferred time. UMD’s preferred time is late summer to early fall.';
      r.next = 'Plan for late summer: ' + LINKS.overseed + '.';
    } else {
      r.verdict = 'in_season';
      r.verdictText = 'You’re in or near UMD’s preferred season, late summer to early fall. The source gives no exact dates.';
      r.next = 'Ready to go: ' + LINKS.overseed + '.';
    }
    return r;
  }

  if (group === 'nc') {
    r.headline = {
      label: 'Lawn',
      text: 'NC State Extension: in the Piedmont, white clover is best sown in early fall, September 15 to October 15. It calls spring too late. Written for the Piedmont; for the mountains and the coastal plain, see the notes below.',
    };
    if (x >= 915 && x <= 1015) {
      r.verdict = 'open';
      r.verdictText = 'Open now. You’re inside NC State’s September 15 to October 15 window.';
      r.next = 'Ready to go: ' + LINKS.overseed + '.';
    } else if (m === 2) {
      r.verdict = 'frost';
      r.verdictText = 'Frost seeding is possible now. NC State: “You can try frost seeding white and red clover during February,” but fall is still best.';
      r.next = 'How it works: ' + LINKS.frost + '. Otherwise, the best window opens September 15.';
    } else if (x > 1015 || m === 1) {
      r.verdict = 'past';
      r.verdictText = 'Past the best window for this year.';
      r.next = 'Next: you can try ' + LINKS.frost + ' in February, or wait for the September 15 to October 15 window.';
    } else {
      r.verdict = 'not_yet';
      r.verdictText = 'Not yet. NC State says spring is too late; the best window opens September 15.';
      r.next = 'Plan ahead: ' + LINKS.overseed + '.';
    }
    r.secondary.push({ label: 'Lawn', text: 'Same source: frost seeding white clover in February is possible, but fall is still best.' });
    r.secondary.push({
      label: 'Pasture guidance (by region)',
      text: 'NC State Extension’s forage planting guide gives white clover dates by region. Piedmont and Coastal Plain: best September 15 to October 15, possible February 20 to March 20. Mountains above 2,500 feet: best in September, possible in August. Frost seeding everywhere: best February 1 to 15. Written for pastures, not lawns.',
    });
    r.secondary.push({
      label: 'Christmas tree ground cover (mountains)',
      text: 'NC State Extension’s protocol for white clover under Fraser fir Christmas trees gives these windows for the NC mountains: fall August 15 to September 15, spring March 1 to April 15, and frost sowing January 1 to February 28. Written for ground cover in tree plantings, not lawns.',
    });
    return r;
  }

  if (group === 'ky') {
    r.verdict = 'research';
    r.headline = {
      label: 'Turf research',
      text: 'A University of Kentucky study planted white clover into existing tall fescue and Kentucky bluegrass in April, July and October. The July planting gave the most clover; spring and summer both worked; October did worst. These are research planting dates, not a published window.',
    };
    if (m === 7) { r.verdict = 'in_season'; r.verdictText = 'July was the study’s best planting month.'; }
    else if (m === 4) { r.verdict = 'in_season'; r.verdictText = 'April plantings worked in the study, though July did better.'; }
    else if (m === 10) r.verdictText = 'October was the weakest of the study’s three planting dates.';
    else r.verdictText = 'The study didn’t test this month, so it can’t say whether now is too late.';
    r.next = 'How to do it: ' + LINKS.overseed + '.';
    r.secondary.push({
      label: 'Pasture guidance',
      text: 'University of Kentucky Cooperative Extension says frost seeding is best in late winter or very early spring (February and early March). It was written for pastures; see ' + LINKS.frost + '.',
    });
    return r;
  }

  if (group === 'mi') {
    r.verdict = 'no_dates';
    r.headline = {
      label: 'Lawn',
      text: 'Michigan State University Extension (an Ask Extension answer from an Advanced Master Gardener volunteer): the preferred time to seed micro clover is late summer to early fall, to avoid competition with lawn weeds. It can be seeded in spring if you don’t use crabgrass pre-emergent or broadleaf weed killers on the lawn.',
    };
    r.verdictText = 'The source gives seasons, not dates.';
    r.next = 'How to do it: ' + LINKS.overseed + '.';
    return r;
  }

  if (group === 'va') {
    r.verdict = 'no_dates';
    r.headline = {
      label: 'Lawn',
      text: 'Fairfax County Master Gardeners (one volunteer’s article, northern Virginia): tall fescue and microclover are planted in the fall, as soon as the soil temperature falls below 72°F and the forecast shows no heat wave coming. Written for Fairfax County, in northern Virginia.',
    };
    r.verdictText = 'The source gives a season and a soil-temperature trigger, not dates.';
    r.next = 'How to do it: ' + LINKS.overseed + '.';
    return r;
  }

  if (group === 'il') {
    r.headline = {
      label: 'Lawn',
      text: 'University of Illinois Extension: to establish microclover in a lawn, plan to plant between early spring and late summer. It adds that microclover does not tolerate high heat and drought and does not do well in shade.',
    };
    if (m >= 3 && m <= 8) {
      r.verdict = 'in_season';
      r.verdictText = 'You’re inside Illinois Extension’s early spring to late summer span. The source gives no exact dates.';
      r.next = 'Ready to go: ' + LINKS.overseed + '.';
    } else if (m >= 9 && m <= 11) {
      r.verdict = 'past';
      r.verdictText = 'Past Illinois Extension’s span, which ends in late summer. The source gives no exact end date.';
      r.next = 'Next: early spring. Over winter, read about ' + LINKS.dormant + ' (not written for Illinois lawns).';
    } else {
      r.verdict = 'not_yet';
      r.verdictText = 'Not yet. Illinois Extension’s span opens in early spring.';
      r.next = 'Plan ahead: ' + LINKS.overseed + '.';
    }
    return r;
  }

  if (group === 'ok') {
    r.headline = {
      label: 'Lawn',
      text: 'Tulsa Master Gardeners (an undated newsletter article from a volunteer program): in Oklahoma, plant white clover from mid-September through October, or from mid-February through early April, just as you would fescue. It says fall planting offers the best results.',
    };
    if (x >= 915 && m <= 10) {
      r.verdict = 'open';
      r.verdictText = 'Open now. You’re inside the fall window, mid-September through October, which the source calls the best time.';
      r.next = 'Ready to go: ' + LINKS.overseed + '.';
    } else if ((m === 2 && x >= 215) || m === 3) {
      r.verdict = 'open';
      r.verdictText = 'Open now. You’re inside the spring window, mid-February through early April. The source says fall gives better results.';
      r.next = 'Ready to go: ' + LINKS.overseed + '.';
    } else if (m === 4) {
      r.verdict = 'in_season';
      r.verdictText = 'At the end of the spring window. The source says it runs through early April and prints no exact last day, so early April still counts and later in April doesn’t.';
      r.next = 'Ready to go: ' + LINKS.overseed + '. If you miss it, the fall window opens mid-September.';
    } else if (m >= 11 || m === 1 || m === 2) {
      r.verdict = 'past';
      r.verdictText = 'Past the fall window for this year.';
      r.next = 'Next: the spring window opens mid-February; the fall window (best) opens mid-September.';
    } else {
      r.verdict = 'not_yet';
      r.verdictText = 'Not a sowing time. The fall window, which the source calls best, opens mid-September.';
      r.next = 'Plan ahead: ' + LINKS.overseed + '.';
    }
    return r;
  }

  if (group === 'nh') {
    r.headline = {
      label: 'Lawn',
      text: 'UNH Extension Infoline (an Ask Extension answer from a Master Gardener volunteer, April 2026): the best time to plant in New Hampshire is late summer, mid-August to early September, or early spring. It says fall planting lets the clover root before the first frost without competing with heavy spring weed growth.',
    };
    if (x >= 815 && m === 8) {
      r.verdict = 'open';
      r.verdictText = 'Open now. You’re inside the late-summer window, mid-August to early September.';
      r.next = 'Ready to go: ' + LINKS.overseed + '.';
    } else if (m === 9 && x <= 910) {
      r.verdict = 'in_season';
      r.verdictText = 'At the end of the late-summer window. The source says it runs to early September and prints no exact last day; the checker counts September 1 to 10 as early September.';
      r.next = 'Ready to go: ' + LINKS.overseed + '. If you miss it, early spring is the other option.';
    } else if (m >= 3 && m <= 5) {
      r.verdict = 'no_dates';
      r.verdictText = 'Early spring is the source’s other option, and it gives no dates for it. Late summer is the window it explains.';
      r.next = 'How to do it: ' + LINKS.overseed + '.';
    } else if (m >= 9 || m <= 2) {
      r.verdict = 'past';
      r.verdictText = 'Past the late-summer window for this year.';
      r.next = 'Next: early spring, or the mid-August window. Over winter, read about ' + LINKS.frost + ' and ' + LINKS.dormant + ' (neither is written for New Hampshire lawns).';
    } else {
      r.verdict = 'not_yet';
      r.verdictText = 'Not yet. The late-summer window opens in mid-August.';
      r.next = 'Plan ahead: ' + LINKS.overseed + '.';
    }
    return r;
  }

  if (group === 'or') {
    r.verdict = 'no_dates';
    r.headline = {
      label: 'Lawn',
      text: 'An Ask Extension expert answer (Polk County, Oregon, September 2025): autumn is the ideal time to plant clover, once temperatures moderate and there is an opportunity for rain. It was asked from Polk County, west of the Cascades; the high desert east of the Cascades is colder and may differ.',
    };
    r.verdictText = 'The source gives a season and weather cues, not dates.';
    r.next = 'How to do it: ' + LINKS.overseed + '.';
    return r;
  }

  if (group === 'ia') {
    r.verdict = 'no_dates';
    r.headline = {
      label: 'Lawn',
      text: 'Iowa State University Extension (its alternative lawns guide to Dutch white clover): plant in the spring after it starts warming up, or in late summer, a couple of months before the first frost.',
    };
    r.verdictText = 'The source gives seasons, not dates.';
    r.next = 'How to do it: ' + LINKS.overseed + '.';
    r.secondary.push({
      label: 'Bee lawn',
      text: 'Iowa State University Extension: for bee lawns, dormant sowing in late fall (late November, early December) or spring (late April, early May) is best. Its bee lawn plant list includes micro clover.',
    });
    r.secondary.push({
      label: 'Farm cover crop',
      text: 'The USDA and Iowa State white clover cover crop sheet lists fall seeding from early August to early September and spring seeding from early April to mid-May, with a minimum germination soil temperature of 42°F. It was written for farm cover crops, not lawns.',
    });
    return r;
  }

  if (group === 'mn') {
    r.verdict = 'no_dates';
    r.headline = {
      label: 'Lawn',
      text: 'University of Minnesota Extension (an Ask Extension answer relaying the UMN Bee Lab’s bee lawn toolkit): the best time to seed is in the fall, with the seed sprouting in spring; overseeding in early spring is second best.',
    };
    r.verdictText = 'The source gives no exact dates.';
    r.next = 'Background: ' + LINKS.dormant + '.';
    r.secondary.push({
      label: 'Bee lawn mix',
      text: 'UMN’s bee lawn guide (fine fescue, white clover and other flowers) recommends dormant seeding from early November to mid-December in Minnesota, or spring seeding from mid-May to early June, and says summer and fall are not good times.',
    });
    return r;
  }

  r.headline = null;
  r.verdictText = NO_WINDOW;

  if (group === 'vt') {
    r.secondary.push({
      label: 'Pasture guidance',
      text: 'University of Vermont Extension gives no date for frost seeding: it needs soil that freezes and thaws, a thin stand, and not sandy soil. Written for pastures; see ' + LINKS.frost + '.',
    });
  } else if (group === 'ma') {
    r.secondary.push({
      label: 'Context',
      text: 'UMass Extension notes that clover seeds germinate under cool, moist conditions in the spring, early summer or fall. That describes when clover sprouts, not when to sow it.',
    });
  }
  r.next = 'Fallbacks to read about: ' + LINKS.frost + ' (thin lawns, freezing soil) and ' + LINKS.dormant + '.';
  return r;
}

// ---------------------------------------------------------------------------
// "Remind me" calendar file (.ics), built in the browser.
// Offered only where the source prints a date, a month or a season the checker can
// put on a calendar, and only while that window is closed. `own: true` marks a day
// we picked inside a season the source names without dates; the text says so.
// No reminder for areas whose source ties sowing to weather or soil temperature
// (VA, OR), points to several seasons (IA, MN), or has no lawn window (VT, MA, rest).
// The `ar`, `mo` and `wy` entries do nothing until those states are in GROUPS.
const REMINDERS = {
  nc: [{ m: 9, d: 15, basis: 'NC State Extension’s best window for the Piedmont is September 15 to October 15.' }],
  ok: [
    { m: 2, d: 15, own: true, basis: 'Tulsa Master Gardeners give a spring window of mid-February through early April, and say fall gives better results.' },
    { m: 9, d: 15, own: true, basis: 'Tulsa Master Gardeners give a fall window of mid-September through October, and call it the best time.' },
  ],
  nh: [{ m: 8, d: 15, own: true, basis: 'A UNH Extension Infoline answer gives late summer, mid-August to early September.' }],
  ky: [{ m: 7, d: 1, own: true, basis: 'In a University of Kentucky study, the July planting gave the most clover. That is a research planting date, not a published window.' }],
  md_de_dc: [{ m: 8, d: 15, own: true, basis: 'University of Maryland Extension’s preferred time is late summer to early fall.' }],
  mi: [{ m: 8, d: 15, own: true, lastMonth: 10, basis: 'A Michigan State University Extension answer gives late summer to early fall as the preferred time.' }],
  il: [{ m: 3, d: 1, own: true, basis: 'University of Illinois Extension says to plant between early spring and late summer.' }],
  ar: [{ m: 3, d: 1, own: true, basis: 'A University of Arkansas Cooperative Extension answer gives March to very early April.' }],
  mo: [
    { m: 3, d: 1, own: true, lastMonth: 4, basis: 'An archived University of Missouri Extension guide (2018) gives late summer or early spring.' },
    { m: 8, d: 15, own: true, lastMonth: 9, basis: 'An archived University of Missouri Extension guide (2018) gives late summer or early spring.' },
  ],
  wy: [{ m: 3, d: 15, own: true, lastMonth: 5, basis: 'A Laramie County Master Gardeners article gives mid-March to mid-April, or when temperatures will stay above 40°F, so check your forecast first.' }],
};

const CHECKER_PAGE = 'https://lawnseedpicker.com/when-to-plant-clover';

export function reminderFor(r, now) {
  const list = REMINDERS[r.group];
  if (!list || SOW_NOW.indexOf(r.verdict) !== -1) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let best = null;
  for (const w of list) {
    const thisYear = new Date(today.getFullYear(), w.m - 1, w.d);
    // Some areas can be plantable without an "open" verdict (a season with no dates, or
    // Wyoming's temperature rule), so stay quiet until lastMonth ends.
    if (w.lastMonth && today >= thisYear && today.getMonth() + 1 <= w.lastMonth) return null;
    const date = thisYear > today ? thisYear : new Date(today.getFullYear() + 1, w.m - 1, w.d);
    if (!best || date < best.date) best = { group: r.group, date, own: !!w.own, basis: w.basis };
  }
  const week = new Date(best.date.getFullYear(), best.date.getMonth(), best.date.getDate() - 7);
  best.events = [];
  if (week > today) {
    best.events.push({ id: 'week-before', date: week, title: 'Clover: about a week until sowing time',
      body: 'Time to get seed and check the lawn.' });
  }
  best.events.push({ id: 'start', date: best.date, title: 'Clover: sowing time starts about now',
    body: 'Check your window again before you sow.' });
  return best;
}

export function reminderNote(rem) {
  return rem.basis + (rem.own ? ' The source prints no exact start day, so the reminder date is ours.' : '');
}

function icsDay(d) {
  return '' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
}

function icsText(s) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

// One-tap alternative to the file: a prefilled Google Calendar event, saved by the
// visitor. A link holds one event, so it uses the earlier day (a week before, if
// that's still ahead) and names the sowing day in the title.
export function googleCalendarUrl(rem) {
  const e = rem.events[0];
  const end = new Date(e.date.getFullYear(), e.date.getMonth(), e.date.getDate() + 1);
  const day = rem.date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const page = CHECKER_PAGE + '?utm_source=calendar&utm_content=clover-google#checker';
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    '&text=' + encodeURIComponent('Clover: sowing time starts about ' + day) +
    '&dates=' + icsDay(e.date) + '/' + icsDay(end) +
    '&details=' + encodeURIComponent('Time to get seed and check the lawn.\n' + reminderNote(rem) + '\nCheck your ZIP: ' + page);
}

// iPhones open the "add to calendar" screen only when the file has a real address
// (Jon's phone test, Dec 23, 2026); a file made in the browser just downloads. So the
// files are pre-built in /calendar/ by scripts/build-clover-calendar.mjs. After
// changing REMINDERS or the wording, or to add a year, re-run that script.
export const REMINDER_YEARS = [2027, 2028, 2029];

export function reminderFile(rem) {
  if (REMINDER_YEARS.indexOf(rem.date.getFullYear()) === -1) return null; // page falls back to a download
  return '/calendar/clover-' + rem.group.replace(/_/g, '-') + '-' + icsDay(rem.date) + (rem.events.length === 1 ? '-day' : '') + '.ics';
}

// Every reminder that needs a file: one seen from a month ahead (both entries), and
// one seen the day before (-day), so the last week doesn't add an entry in the past.
export function allReminders() {
  const all = [];
  Object.keys(REMINDERS).forEach(function (group) {
    REMINDERS[group].forEach(function (w) {
      REMINDER_YEARS.forEach(function (y) {
        [30, 1].forEach(function (ahead) {
          all.push(reminderFor({ group: group, verdict: 'not_yet' }, new Date(y, w.m - 1, w.d - ahead)));
        });
      });
    });
  });
  return all;
}

// Calendar lines may not run past 75 bytes; 60 characters leaves room for curly quotes.
function icsFold(line) {
  return (line.match(/.{1,60}/gu) || ['']).join('\r\n ');
}

export function buildReminderIcs(rem, stamp) {
  const dtstamp = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LawnSeedPicker//Clover window reminder//EN', 'CALSCALE:GREGORIAN'];
  rem.events.forEach(function (e) {
    const url = CHECKER_PAGE + '?utm_source=calendar&utm_content=clover-' + e.id + '#checker';
    const end = new Date(e.date.getFullYear(), e.date.getMonth(), e.date.getDate() + 1);
    lines.push(
      'BEGIN:VEVENT',
      'UID:clover-' + rem.group + '-' + icsDay(rem.date) + '-' + e.id + '@lawnseedpicker.com',
      'DTSTAMP:' + dtstamp,
      'DTSTART;VALUE=DATE:' + icsDay(e.date),
      'DTEND;VALUE=DATE:' + icsDay(end),
      'SUMMARY:' + icsText(e.title),
      'DESCRIPTION:' + icsText(e.body + '\n' + reminderNote(rem) + '\nCheck your ZIP: ' + url),
      'URL:' + url,
      'TRANSP:TRANSPARENT',
      'END:VEVENT'
    );
  });
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}
