#!/usr/bin/env node
// indexnow.mjs — tells Bing (and other IndexNow engines) which pages changed in a push.
// Run by .github/workflows/indexnow.yml on every push to main. Node built-ins only.
//
// Usage: node scripts/indexnow.mjs <base-sha> <head-sha> [--dry-run]
//
// Rules:
//   - Only pages listed in sitemap.xml are sent (so 404, legal pages not in the
//     sitemap, scripts and assets are never submitted).
//   - A changed root `name.html` maps to https://lawnseedpicker.com/name;
//     `index.html` to `/`; anything under `picker/` to `/picker/`; a tool script
//     (clover-windows.js, grass-windows.js, watering-plan.js) to its page.
//   - The key is the hex name of the single `<key>.txt` file at the repo root,
//     whose content must equal its name (IndexNow's ownership check).
//   - Nothing changed in the sitemap → no request (exit 0).

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HOST = 'lawnseedpicker.com';
const ORIGIN = `https://${HOST}`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function findKey(root = ROOT) {
  const keys = fs.readdirSync(root).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  if (keys.length !== 1) throw new Error(`expected exactly one IndexNow key file at the repo root, found ${keys.length}`);
  const key = keys[0].slice(0, -4);
  const content = fs.readFileSync(path.join(root, keys[0]), 'utf8').trim();
  if (content !== key) throw new Error('IndexNow key file content does not match its name');
  return key;
}

export function sitemapUrls(xml) {
  return new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()));
}

// Tool scripts render their page's results, so a change to one changes that page.
const TOOL_PAGES = {
  'clover-windows.js': 'when-to-plant-clover',
  'grass-windows.js': 'when-to-plant-grass-seed',
  'watering-plan.js': 'watering-new-grass-seed',
};

export function fileToUrl(file) {
  if (file.startsWith('picker/')) return `${ORIGIN}/picker/`;
  if (TOOL_PAGES[file]) return `${ORIGIN}/${TOOL_PAGES[file]}`;
  if (file.includes('/') || !file.endsWith('.html')) return null;
  return file === 'index.html' ? `${ORIGIN}/` : `${ORIGIN}/${file.slice(0, -5)}`;
}

export function urlsToSubmit(changedFiles, sitemap) {
  const out = new Set();
  for (const f of changedFiles) {
    const u = fileToUrl(f);
    if (u && sitemap.has(u)) out.add(u);
  }
  return [...out].sort();
}

function changedFiles(base, head) {
  // A brand-new branch or a force push gives an all-zero base; fall back to the head commit alone.
  const range = /^0+$/.test(base) ? [`${head}~1`, head] : [base, head];
  const out = execFileSync('git', ['diff', '--name-only', '--diff-filter=AMR', ...range], { cwd: ROOT, encoding: 'utf8' });
  return out.split('\n').map((s) => s.trim()).filter(Boolean);
}

async function main() {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry-run');
  const [base, head] = args.filter((a) => !a.startsWith('--'));
  if (!base || !head) {
    console.error('usage: node scripts/indexnow.mjs <base-sha> <head-sha> [--dry-run]');
    process.exit(2);
  }
  const key = findKey();
  const sitemap = sitemapUrls(fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'));
  const files = changedFiles(base, head);
  const urls = urlsToSubmit(files, sitemap);
  console.log(`changed files: ${files.length}; sitemap pages to submit: ${urls.length}`);
  urls.forEach((u) => console.log('  ' + u));
  if (!urls.length) return;
  const body = { host: HOST, key, keyLocation: `${ORIGIN}/${key}.txt`, urlList: urls };
  if (dry) {
    console.log('dry run, not sent:', JSON.stringify(body));
    return;
  }
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  });
  console.log(`IndexNow responded ${res.status} ${res.statusText}`);
  // 200 = accepted, 202 = accepted pending key check. Anything else fails the run so GitHub emails Jon.
  if (res.status !== 200 && res.status !== 202) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
