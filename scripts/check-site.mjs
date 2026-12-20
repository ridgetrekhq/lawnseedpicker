#!/usr/bin/env node
// check-site.mjs — site consistency checks for the root guide pages.
// Node built-ins only; reads only files in this repo (no network, no /sources).
//
// Ported from the Dec 19, 2026 live-site audit script (QUEUE Q4 -> Q8).
// FAILS (exit 1) on:
//   - JSON-LD that does not parse
//   - FAQ count differs between the visible FAQ and FAQPage JSON-LD
//   - a JSON-LD question with no visible twin, or a visible FAQ question missing from JSON-LD
//   - a number in one FAQ answer (visible or JSON-LD) that the other side lacks
//   - byline "Updated" date ≠ JSON-LD dateModified
//   - dateModified (or byline) ≠ sitemap lastmod
//   - a root page missing from sitemap.xml (404 excepted), or a sitemap URL with no file
//   - canonical ≠ https://lawnseedpicker.com/<slug>
//   - an internal link (pages and root tool scripts) to a page that doesn't exist,
//     or to an #anchor with no matching id
//   - an internal link written with .html in a root page or root tool script
//   - a tool page that no other page links to (orphan tool)
// REPORTS ONLY (never fails):
//   - JSON-LD answer words missing from the visible answer (house-style paraphrase triggers this)
//   - tool links per page, and pages with few inbound links
//
// Usage: node scripts/check-site.mjs [--verbose] [repoDir]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = 'https://lawnseedpicker.com/';
export const TOOLS = {
  '/when-to-plant-clover': 'clover checker',
  '/when-to-plant-grass-seed': 'grass window',
  '/watering-new-grass-seed': 'watering tool',
  '/clover-seed-calculator': 'clover calculator',
  '/picker/': 'picker',
};
const MONTHS = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
const STOP = new Set(['percent', 'that', 'which', 'because', 'since', 'such', 'than', 'then', 'this', 'these', 'those', 'with', 'from', 'also', 'while']);
const ASSET_RE = /\.(png|ico|xml|txt|css|js|webmanifest|jpg|jpeg|webp|svg|pdf|csv|md|json)$/;

const iso = (s) => {
  const m = s.match(/([A-Z][a-z]+) (\d+), (\d{4})/);
  return m && MONTHS[m[1]] ? `${m[3]}-${String(MONTHS[m[1]]).padStart(2, '0')}-${m[2].padStart(2, '0')}` : null;
};
const lineOf = (text, idx) => text.slice(0, idx).split('\n').length;
const norm = (s) => s
  .replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–').replace(/&deg;/g, '°')
  .replace(/&amp;/g, '&').replace(/&rsquo;/g, '’').replace(/&lsquo;/g, '‘')
  .replace(/[’‘]/g, "'").replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
const tokens = (t) => new Set((t.toLowerCase()
  .replace(/n't/g, ' not').replace(/'s\b/g, ' is').replace(/'re\b/g, ' are')
  .replace(/(\d),(\d)/g, '$1$2')
  .match(/[a-z]{4,}|\d+(\.\d+)?/g) || []));
const isNum = (t) => /^\d/.test(t);

function slugOf(file) { return file === 'index.html' ? '' : file.replace(/\.html$/, ''); }

function readSitemap(dir) {
  const xml = fs.readFileSync(path.join(dir, 'sitemap.xml'), 'utf8');
  const map = {};
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = (m[1].match(/<loc>([^<]*)<\/loc>/) || [])[1];
    const lastmod = (m[1].match(/<lastmod>([^<]*)<\/lastmod>/) || [])[1] || null;
    if (loc && loc.startsWith(SITE)) map[loc.slice(SITE.length).replace(/\/$/, '')] = lastmod;
  }
  return map;
}

function htmlFaqs(h) {
  const start = h.search(/<h2[^>]*>[^<]*(Frequently|FAQ|Common questions|Questions)[^<]*<\/h2>/i);
  const out = [];
  if (start < 0) return out;
  const rest = h.slice(start);
  const endRel = rest.slice(5).search(/<h2|<\/article>/i);
  const seg = endRel < 0 ? rest : rest.slice(0, endRel + 5);
  for (const m of seg.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>([\s\S]*?)(?=<h3|$)/g)) {
    out.push({ q: norm(m[1]), a: norm(m[2].split(/<div class="sources"/)[0]), line: lineOf(h, start + m.index) });
  }
  return out;
}

function linksIn(text) {
  // Skips hrefs that inline scripts build by string concatenation (e.g. "/' + g.slug + '").
  return [...text.matchAll(/href="(\/[^"#?]*)(#[^"]*)?"/g)]
    .filter((m) => !/['+`$]/.test(m[0]))
    .map((m) => ({ p: m[1], frag: m[2] || '', idx: m.index }));
}

/**
 * Audits the repo at `dir`. Returns { errors, notes, pages }.
 * errors/notes are strings prefixed with the file name.
 */
export function auditSite(dir) {
  const errors = [];
  const notes = [];
  const pages = {};
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort();
  const scripts = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
  const slugs = new Set(files.map(slugOf));
  const html = Object.fromEntries(files.map((f) => [slugOf(f), fs.readFileSync(path.join(dir, f), 'utf8')]));
  const smap = readSitemap(dir);
  const inbound = {};
  const hasId = (slug, id) => new RegExp(`id="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(html[slug] || '');

  for (const loc of Object.keys(smap)) {
    if (loc === 'picker') continue;
    if (!slugs.has(loc)) errors.push(`sitemap.xml: URL /${loc} has no matching .html file`);
  }

  const checkLink = (from, file, text, x) => {
    const where = `${file} L${lineOf(text, x.idx)}`;
    const tgt = x.p.replace(/^\//, '').replace(/\/$/, '');
    if (ASSET_RE.test(tgt) && !tgt.endsWith('.html')) return;
    if (tgt.startsWith('pins/') || tgt.startsWith('images/') || tgt.startsWith('data/') || tgt === 'picker' || tgt.startsWith('picker/')) {
      if (tgt === 'picker' || tgt.startsWith('picker/')) (inbound.picker ??= new Set()).add(from);
      return;
    }
    if (x.p.endsWith('.html')) errors.push(`${where}: internal link written with .html: ${x.p}`);
    const t2 = tgt.replace(/\.html$/, '');
    if (!slugs.has(t2)) { errors.push(`${where}: link to missing page: ${x.p}`); return; }
    if (t2 !== from) (inbound[t2] ??= new Set()).add(from);
    if (x.frag.length > 1 && !hasId(t2, x.frag.slice(1))) errors.push(`${where}: anchor ${x.p}${x.frag} has no matching id`);
  };

  for (const f of files) {
    const h = html[slugOf(f)];
    const slug = slugOf(f);
    const r = { tools: {} };

    // JSON-LD
    const blocks = [];
    for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { blocks.push(JSON.parse(m[1])); } catch (e) { errors.push(`${f} L${lineOf(h, m.index)}: JSON-LD does not parse: ${e.message}`); }
    }
    const faqs = [];
    let dm = null;
    JSON.stringify(blocks, (k, v) => {
      if (v && v['@type'] === 'FAQPage' && Array.isArray(v.mainEntity)) faqs.push(...v.mainEntity);
      if (v && v.dateModified && !dm) dm = v.dateModified;
      return v;
    });

    // FAQ sync
    const hf = htmlFaqs(h);
    r.faq = `${hf.length}/${faqs.length}`;
    if (faqs.length || hf.length) {
      if (faqs.length !== hf.length) errors.push(`${f}: FAQ count visible ${hf.length} vs JSON-LD ${faqs.length}`);
      for (const q of faqs) {
        const twin = hf.find((x) => x.q === norm(q.name || ''));
        if (!twin) { errors.push(`${f}: JSON-LD question has no visible twin: "${q.name}"`); continue; }
        const J = tokens(norm(q.acceptedAnswer?.text || ''));
        const H = tokens(twin.a);
        const numsJ = [...J].filter((t) => isNum(t) && !H.has(t));
        const numsH = [...H].filter((t) => isNum(t) && !J.has(t));
        if (numsJ.length) errors.push(`${f} L${twin.line}: FAQ "${q.name}": JSON-LD answer has numbers missing from the visible answer: ${numsJ.join(', ')}`);
        if (numsH.length) errors.push(`${f} L${twin.line}: FAQ "${q.name}": visible answer has numbers missing from JSON-LD: ${numsH.join(', ')}`);
        const words = [...J].filter((t) => !isNum(t) && !H.has(t) && !STOP.has(t));
        if (words.length) notes.push(`${f} L${twin.line}: FAQ "${q.name}": JSON-LD words not in visible answer (info): ${words.join(', ')}`);
      }
      for (const x of hf) if (!faqs.find((q) => norm(q.name || '') === x.q)) errors.push(`${f} L${x.line}: visible FAQ question missing from JSON-LD: "${x.q}"`);
    }

    // Dates
    const h1End = h.indexOf('</h1>');
    const upd = h.match(/Updated ([A-Z][a-z]+ \d+, \d{4})/);
    const by = upd && h1End >= 0 && h.indexOf(upd[0]) < h1End + 600 ? iso(upd[1]) : null;
    if (dm && by && dm !== by) errors.push(`${f}: byline Updated ${by} vs dateModified ${dm}`);
    const eff = dm || by;
    if (slug !== '404') {
      if (!(slug in smap)) errors.push(`${f}: not in sitemap.xml`);
      else if (eff && smap[slug] && eff !== smap[slug]) errors.push(`${f}: dateModified ${eff} vs sitemap lastmod ${smap[slug]}`);
    }

    // Canonical
    const can = (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
    if (can && can !== `${SITE}${slug}`) errors.push(`${f}: canonical ${can} ≠ ${SITE}${slug}`);

    // Links
    const links = linksIn(h);
    for (const t in TOOLS) r.tools[TOOLS[t]] = links.filter((x) => x.p === t || (t === '/picker/' && x.p === '/picker')).length;
    for (const x of links) checkLink(slug, f, h, x);
    for (const m of h.matchAll(/href="#([^"]+)"/g)) {
      if (!hasId(slug, m[1])) errors.push(`${f} L${lineOf(h, m.index)}: in-page anchor #${m[1]} has no id`);
    }
    pages[slug || '/'] = r;
  }

  // Links that the root tool scripts build in JavaScript
  for (const s of scripts) {
    const t = fs.readFileSync(path.join(dir, s), 'utf8');
    for (const x of linksIn(t)) checkLink(`(script) ${s}`, s, t, x);
  }

  for (const [slug, r] of Object.entries(pages)) {
    const key = slug === '/' ? '' : slug;
    r.inbound = inbound[key] ? [...inbound[key]].filter((x) => !x.startsWith('(script)')).length : 0;
    if (r.inbound < 3 && slug !== '404' && slug !== '/') notes.push(`${slug}.html: only ${r.inbound} other page(s) link here (info)`);
  }
  for (const [t, name] of Object.entries(TOOLS)) {
    const key = t.replace(/^\//, '').replace(/\/$/, '');
    const n = inbound[key] ? [...inbound[key]].filter((x) => !x.startsWith('(script)') && x !== key).length : 0;
    if (n === 0) errors.push(`${name} (${t}): no page links to this tool`);
    else notes.push(`${name} (${t}): linked from ${n} page(s) (info)`);
  }
  return { errors, notes, pages };
}

function main() {
  const args = process.argv.slice(2);
  const verbose = args.includes('--verbose');
  const dir = args.find((a) => !a.startsWith('--')) || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { errors, notes } = auditSite(dir);
  if (verbose) for (const n of notes) console.log(`note: ${n}`);
  for (const e of errors) console.log(`ERROR: ${e}`);
  console.log(`\ncheck-site: ${errors.length} error(s), ${notes.length} note(s)${verbose ? '' : ' (run with --verbose to list notes)'}`);
  if (errors.length) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
