import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileToUrl, sitemapUrls, urlsToSubmit, findKey } from './indexnow.mjs';

const sitemap = sitemapUrls(fs.readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8'));

test('maps files to extensionless URLs', () => {
  assert.equal(fileToUrl('index.html'), 'https://lawnseedpicker.com/');
  assert.equal(fileToUrl('clover-lawn.html'), 'https://lawnseedpicker.com/clover-lawn');
  assert.equal(fileToUrl('picker/src/ui/ResultScreen.js'), 'https://lawnseedpicker.com/picker/');
  assert.equal(fileToUrl('clover-windows.js'), 'https://lawnseedpicker.com/when-to-plant-clover');
  assert.equal(fileToUrl('style.css'), null);
  assert.equal(fileToUrl('scripts/check-links.mjs'), null);
});

test('only sitemap pages are submitted, once each', () => {
  const urls = urlsToSubmit(['clover-lawn.html', '404.html', 'sitemap.xml', 'picker/index.html', 'picker/src/a.js', 'README.md'], sitemap);
  assert.deepEqual(urls, ['https://lawnseedpicker.com/clover-lawn', 'https://lawnseedpicker.com/picker/']);
});

test('the repo has exactly one valid key file', () => {
  assert.match(findKey(), /^[0-9a-f]{32}$/);
});
