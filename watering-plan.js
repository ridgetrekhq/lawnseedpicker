// New-seed watering schedule for /watering-new-grass-seed (brief:
// claude/Brief_Watering_Schedule_Tool_2026-11-28.md, approved Nov 28, 2026).
//
// Every number below comes from a saved extension source (Lawn Data/Sources).
// Rules:
//   - germination days come from UTenn W160-B's table, and only its days (never
//     its seeding rates);
//   - the dated taper after germination is K-State MF2802's, the only source
//     that gives one;
//   - Phase 1 frequency leads with the Iowa State FAQ; the other sources are
//     listed beside it, never averaged;
//   - for a mix, the slowest grass in it sets the germination dates;
//   - no clover option: none of the six sources covers watering clover.
// Nothing here is regional, so the tool asks for no ZIP code.

const DAY = 24 * 60 * 60 * 1000;

// UTenn W160-B (Samples and Sorochan), table on p.2: approximate days to germinate.
export const GRASSES = {
  kbg: { label: 'Kentucky bluegrass', days: [14, 21], tall_fescue: false },
  tall_fescue: { label: 'Tall fescue', days: [6, 12], tall_fescue: true },
  per_rye: { label: 'Perennial ryegrass', days: [3, 7], tall_fescue: false },
  fine_fescue: { label: 'Fine fescue (chewings, red, sheep)', days: [6, 14], tall_fescue: false },
  mix_kbg: { label: 'A mix that contains Kentucky bluegrass', days: [14, 21], tall_fescue: false, mix: 'Kentucky bluegrass' },
  // Slowest of the bluegrass-free cool-season grasses in the table: fine fescue, 6 to 14.
  mix_no_kbg: { label: 'A mix without Kentucky bluegrass', days: [6, 14], tall_fescue: false, mix: 'fine fescue (the slowest of tall fescue, fine fescue and ryegrass)' },
  bermuda: { label: 'Bermudagrass (hulled seed)', days: [10, 20], warm: true },
  zoysia: { label: 'Zoysia (japonica)', days: [10, 14], warm: true },
  centipede: { label: 'Centipedegrass', days: [10, 20], warm: true },
};

// Seeding dates from November 15 through the end of February are dormant seedings:
// the seed waits for the soil to warm, so a dated schedule from the seeding day
// would be wrong.
function isDormantDate(d) {
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  return md >= 1115 || md <= 229;
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function daysBetween(a, b) {
  return Math.round((startOfDay(b) - startOfDay(a)) / DAY);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmt(d) {
  return MONTHS[d.getMonth()] + ' ' + d.getDate();
}

// Phase 1 wording. The Iowa State FAQ leads (decision Q2); the others follow.
export const PHASE1_LEAD =
  'Iowa State Extension: don’t let the surface dry out. Water lightly, usually about twice a day and up to four times in hot, windy weather, for about the first three weeks.';
export const PHASE1_OTHERS =
  'Other extension sources say: Purdue, two to four times daily depending on the weather; K-State, once or twice a day or more; Ohio State, at least four times during daytime hours before the leaves come up.';

// Builds the schedule for one grass and seeding date, as seen on `today`.
// Returns { grass, phaseToday, steps[], germ, firstMow, events[] } or { error }.
export function buildPlan(grassId, seedDate, today) {
  const g = GRASSES[grassId];
  if (!g) return { error: 'pick_grass' };
  if (!(seedDate instanceof Date) || isNaN(seedDate)) return { error: 'bad_date' };
  const seed = startOfDay(seedDate);
  const now = startOfDay(today);
  const age = daysBetween(seed, now); // days since seeding; negative = future

  if (age > 90) return { grass: g, grassId, seed, phaseToday: 'past', steps: [], events: [] };
  if (isDormantDate(seed)) return { grass: g, grassId, seed, phaseToday: 'dormant', steps: [], events: [] };

  const germFrom = addDays(seed, g.days[0]);
  const germTo = addDays(seed, g.days[1]);
  // K-State's taper starts when germination is complete and seedlings are about an
  // inch tall. We date it from the end of the germination range and say so.
  const w1 = germTo;
  const w2 = addDays(germTo, 7);
  const p3 = addDays(germTo, 14);

  let phaseToday;
  if (age < 0) phaseToday = 'future';
  else if (now < w1) phaseToday = 'p1';
  else if (now < w2) phaseToday = 'p2_week1';
  else if (now < p3) phaseToday = 'p2_week2';
  else phaseToday = 'p3';

  const steps = [
    {
      id: 'p1',
      title: 'Phase 1: seeding to germination (' + fmt(seed) + ' to ' + fmt(addDays(w1, -1)) + ')',
      text: 'Keep the top inch moist. ' + PHASE1_LEAD,
      note: 'Expect seedlings from about ' + fmt(germFrom) + ' to ' + fmt(germTo) + ' (UTenn Extension: ' + g.days[0] + ' to ' + g.days[1] + ' days' + (g.mix ? ', set by ' + g.mix : '') + ').',
    },
    {
      id: 'p2_week1',
      title: 'Phase 2, week 1 (from about ' + fmt(w1) + ')',
      text: 'K-State Research and Extension: once germination is complete and the seedlings are 1 inch tall, water every other day, about 1/4 inch each time.',
      note: 'Start when the seedlings are about an inch tall, not on this date.',
    },
    {
      id: 'p2_week2',
      title: 'Phase 2, week 2 (from about ' + fmt(w2) + ')',
      text: 'K-State: water every third day, about 1/2 inch each time.',
      note: '',
    },
    {
      id: 'p3',
      title: 'Phase 3: established (from about ' + fmt(p3) + ')',
      text: 'K-State: 1 inch of water every 5 to 7 days. Iowa State and Purdue: water deeply and less often once the grass has been mowed two or three times.',
      note: '',
    },
  ];

  const firstMow = g.warm
    ? ''
    : 'First mow (Purdue): start early, at ' + (g.tall_fescue ? '2.0 inches for tall fescue' : '1.5 inches') + '.';

  const events = [
    { id: 'germ', date: germFrom, title: 'Grass seed: seedlings may start appearing', body: 'Keep watering lightly until every grass in the seed is up.' },
    { id: 'p2_week1', date: w1, title: 'Grass seed: Phase 2 starts (water every other day)', body: 'Once seedlings are about an inch tall: every other day, about 1/4 inch each time.' },
    { id: 'p2_week2', date: w2, title: 'Grass seed: Phase 2, week 2 (every third day)', body: 'Every third day, about 1/2 inch each time.' },
    { id: 'p3', date: p3, title: 'Grass seed: Phase 3 (1 inch every 5 to 7 days)', body: 'About 1 inch of water every 5 to 7 days.' },
  ];

  return { grass: g, grassId, seed, phaseToday, steps, germ: [germFrom, germTo], firstMow, events };
}

// ---------------------------------------------------------------------------
// Products (decisions Q9, Q10, Q13). Own tracking ID, so the tool's orders read
// apart from the rest of the site. No prices anywhere.
// ---------------------------------------------------------------------------
export const WATER_TAG = 'lspwater-20';

export const PRODUCTS = {
  timer: { asin: 'B0BMD6534D', text: 'Rain Bird Premium hose-end timer on Amazon' },
  sprinkler: { asin: 'B09YTHWYBS', text: 'Melnor XT Turbo oscillating sprinkler on Amazon' },
  gauge: { asin: 'B0FFSMXBDT', text: 'WondMall stake-mount rain gauge on Amazon' },
  seed: { asin: 'B0GTN8LXC2', text: 'Named-cultivar tall fescue blend on Amazon' }, // shown only to visitors who haven't sown yet (Q12)
};

// Q15: a light straw seed blanket as the Phase 1 fallback, never a substitute for
// watering. Jon chose EZ-Straw (Nov 29, 2026) over the coconut-blend erosion blanket B0D9KT3787,
// which contains coconut fiber.
export const STRAW_BLANKET_OK = true;
export const STRAW_PRODUCT = { asin: 'B00GRSV3X2', text: 'EZ-Straw seed germination blanket on Amazon' };

export function amazonUrl(asin) {
  return 'https://www.amazon.com/dp/' + asin + '?tag=' + WATER_TAG;
}

// The product shown on the "today" line follows the phase.
export function productFor(phaseToday) {
  if (phaseToday === 'p1') {
    // Jon, Nov 29: keep this aligned with Iowa State (2 light waterings a day,
    // up to 4 in hot, windy weather) and Ohio State (at least 4, in daytime hours).
    // Rain Bird 1ZEHTMRP (Jon, Nov 29): up to 4 start times a day, so every cycle
    // can be set in daylight.
    return { id: 'timer', lead: 'A timer keeps up the light, frequent waterings for you. Set 2 start times a day, up to 4 in hot, windy weather (Iowa State), all in daytime hours (Ohio State):' };
  }
  if (phaseToday === 'p2_week1' || phaseToday === 'p2_week2') {
    return { id: 'sprinkler', lead: 'Deeper, less frequent watering needs even coverage:' };
  }
  if (phaseToday === 'p3' || phaseToday === 'past') {
    return { id: 'gauge', lead: 'To know when you’ve put down an inch, rain included:' };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Calendar file (decisions Q5, Q14). Links point to this page only, never to a
// store. Nothing leaves the device: the file is built in the browser.
// ---------------------------------------------------------------------------
const PAGE = 'https://lawnseedpicker.com/watering-new-grass-seed';

function icsDate(d) {
  return '' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
}

function icsEscape(s) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function buildIcs(plan, stamp) {
  const dtstamp = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LawnSeedPicker//Watering schedule//EN', 'CALSCALE:GREGORIAN'];
  plan.events.forEach(function (e) {
    const url = PAGE + '?utm_source=calendar&utm_content=' + e.id + '#schedule';
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + icsDate(plan.seed) + '-' + plan.grassId + '-' + e.id + '@lawnseedpicker.com',
      'DTSTAMP:' + dtstamp,
      'DTSTART;VALUE=DATE:' + icsDate(e.date),
      'DTEND;VALUE=DATE:' + icsDate(addDays(e.date, 1)),
      'SUMMARY:' + icsEscape(e.title),
      'DESCRIPTION:' + icsEscape(e.body + '\nYour full schedule: ' + url),
      'URL:' + url,
      'END:VEVENT'
    );
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
