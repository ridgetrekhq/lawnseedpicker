// Tests for check-site.mjs. Run: node --test scripts/check-site.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auditSite } from './check-site.mjs';

const SITE = 'https://lawnseedpicker.com/';
const TOOL_SLUGS = ['when-to-plant-clover', 'when-to-plant-grass-seed', 'watering-new-grass-seed', 'clover-seed-calculator'];

function page(slug, { body = '', ld = null, updated = null } = {}) {
  const ldTag = ld ? `<script type="application/ld+json">${typeof ld === 'string' ? ld : JSON.stringify(ld)}</script>` : '';
  return `<!doctype html><html><head><link rel="canonical" href="${SITE}${slug}">${ldTag}</head>
<body><article><h1>T</h1>${updated ? `<p class="muted">Updated ${updated}</p>` : ''}
${body}
</article></body></html>`;
}

const FAQ_LD = (answer = 'Use 3 to 6 pounds per 1,000 square feet.') => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Article', dateModified: '2026-11-08' },
    { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'How much seed?', acceptedAnswer: { '@type': 'Answer', text: answer } }] },
  ],
});
const FAQ_HTML = (answer = 'Use 3 to 6 pounds per 1,000 square feet.') =>
  `<h2 id="faq">Frequently asked questions</h2><h3>How much seed?</h3><p>${answer}</p>`;

function build(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lsp-site-'));
  const files = {
    'index.html': page('', { body: `<a href="/picker/">p</a>${TOOL_SLUGS.map((s) => `<a href="/${s}">x</a>`).join('')}<a href="/guide#faq">g</a>` }),
    'guide.html': page('guide', { body: `${FAQ_HTML()}<a href="/">home</a>`, ld: FAQ_LD(), updated: 'November 8, 2026' }),
    'tool.js': `const a = '<a href="/guide">guide</a>';`,
  };
  for (const s of TOOL_SLUGS) files[`${s}.html`] = page(s, { body: '<a href="/guide">g</a>' });
  Object.assign(files, overrides);
  const urls = Object.keys(files).filter((f) => f.endsWith('.html')).map((f) => {
    const slug = f === 'index.html' ? '' : f.replace(/\.html$/, '');
    const lastmod = slug === 'guide' ? '2026-11-08' : '2026-06-17';
    return `<url><loc>${SITE}${slug}</loc><lastmod>${lastmod}</lastmod></url>`;
  });
  files['sitemap.xml'] = overrides['sitemap.xml'] ?? `<urlset>${urls.join('\n')}</urlset>`;
  for (const [f, c] of Object.entries(files)) if (c !== null) fs.writeFileSync(path.join(dir, f), c);
  return dir;
}

const has = (errors, re) => errors.some((e) => re.test(e));

test('clean fixture passes', () => {
  const { errors } = auditSite(build());
  assert.deepEqual(errors, []);
});

test('JSON-LD that does not parse fails', () => {
  const { errors } = auditSite(build({ 'guide.html': page('guide', { body: FAQ_HTML(), ld: '{ "bad": ', updated: 'November 8, 2026' }) }));
  assert.ok(has(errors, /JSON-LD does not parse/));
});

test('FAQ count mismatch and missing twin fail', () => {
  const body = `${FAQ_HTML()}<h3>Extra question?</h3><p>Yes.</p>`;
  const { errors } = auditSite(build({ 'guide.html': page('guide', { body, ld: FAQ_LD(), updated: 'November 8, 2026' }) }));
  assert.ok(has(errors, /FAQ count visible 2 vs JSON-LD 1/));
  assert.ok(has(errors, /visible FAQ question missing from JSON-LD: "Extra question\?"/));
});

test('a number on one side of a FAQ answer only fails', () => {
  const { errors } = auditSite(build({ 'guide.html': page('guide', { body: FAQ_HTML('Use 3 to 8 pounds per 1,000 square feet.'), ld: FAQ_LD(), updated: 'November 8, 2026' }) }));
  assert.ok(has(errors, /visible answer has numbers missing from JSON-LD: 8/));
  assert.ok(has(errors, /JSON-LD answer has numbers missing from the visible answer: 6/));
});

test('paraphrased words are a note, not an error', () => {
  const { errors, notes } = auditSite(build({ 'guide.html': page('guide', { body: FAQ_HTML('Use 3 to 6 pounds per 1,000 feet.'), ld: FAQ_LD(), updated: 'November 8, 2026' }) }));
  assert.deepEqual(errors, []);
  assert.ok(notes.some((n) => /JSON-LD words not in visible answer/.test(n)));
});

test('byline vs dateModified vs sitemap lastmod drift fails', () => {
  const { errors } = auditSite(build({ 'guide.html': page('guide', { body: FAQ_HTML(), ld: FAQ_LD(), updated: 'December 1, 2026' }) }));
  assert.ok(has(errors, /byline Updated 2026-12-01 vs dateModified 2026-11-08/));
  const ld = FAQ_LD(); ld['@graph'][0].dateModified = '2026-12-01';
  const r2 = auditSite(build({ 'guide.html': page('guide', { body: FAQ_HTML(), ld, updated: 'December 1, 2026' }) }));
  assert.ok(has(r2.errors, /dateModified 2026-12-01 vs sitemap lastmod 2026-11-08/));
});

test('page missing from sitemap, and sitemap URL with no file, fail', () => {
  const sm = `<urlset><url><loc>${SITE}</loc></url><url><loc>${SITE}gone</loc></url></urlset>`;
  const { errors } = auditSite(build({ 'sitemap.xml': sm }));
  assert.ok(has(errors, /guide\.html: not in sitemap\.xml/));
  assert.ok(has(errors, /URL \/gone has no matching \.html file/));
});

test('canonical mismatch fails', () => {
  const html = page('guide', { body: FAQ_HTML(), ld: FAQ_LD(), updated: 'November 8, 2026' }).replace(`${SITE}guide`, `${SITE}guide.html`);
  const { errors } = auditSite(build({ 'guide.html': html }));
  assert.ok(has(errors, /canonical .* ≠ https:\/\/lawnseedpicker\.com\/guide/));
});

test('broken links, broken anchors and .html links fail, in pages and tool scripts', () => {
  const idx = page('', { body: `<a href="/picker/">p</a>${TOOL_SLUGS.map((s) => `<a href="/${s}">x</a>`).join('')}<a href="/nope">n</a><a href="/guide#missing">g</a><a href="/guide.html">h</a><a href="#top">t</a>` });
  const { errors } = auditSite(build({ 'index.html': idx, 'tool.js': `x = '<a href="/also-nope">y</a>';` }));
  assert.ok(has(errors, /index\.html L\d+: link to missing page: \/nope/));
  assert.ok(has(errors, /anchor \/guide#missing has no matching id/));
  assert.ok(has(errors, /internal link written with \.html: \/guide\.html/));
  assert.ok(has(errors, /in-page anchor #top has no id/));
  assert.ok(has(errors, /tool\.js L1: link to missing page: \/also-nope/));
});

test('links built by string concatenation in inline scripts are skipped', () => {
  const body = `${FAQ_HTML()}<script>html += '<a href="/' + g.slug + '">x</a>';</script>`;
  const { errors } = auditSite(build({ 'guide.html': page('guide', { body, ld: FAQ_LD(), updated: 'November 8, 2026' }) }));
  assert.deepEqual(errors, []);
});

test('a tool page no other page links to fails', () => {
  const idx = page('', { body: `<a href="/picker/">p</a>${TOOL_SLUGS.filter((s) => s !== 'watering-new-grass-seed').map((s) => `<a href="/${s}">x</a>`).join('')}<a href="/guide#faq">g</a>` });
  const { errors } = auditSite(build({ 'index.html': idx }));
  assert.ok(has(errors, /watering tool \(\/watering-new-grass-seed\): no page links to this tool/));
});
