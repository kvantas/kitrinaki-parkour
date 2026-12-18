// The release build must be one self-contained HTML file: inline <style> and <script>,
// no local .js/.css references and no module scripts (those do not load over file://).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from '../tools/build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'dist', 'index.html');

test('build writes a self-contained dist/index.html', async () => {
  await build();
  assert.ok(existsSync(outFile), 'dist/index.html exists');
  const html = readFileSync(outFile, 'utf8');

  assert.match(html, /<style>/, 'has an inline <style>');
  assert.match(html, /<script>[\s\S]*?<\/script>/, 'has an inline classic <script>');
  assert.doesNotMatch(html, /<script[^>]*\bsrc=/, 'no script src');
  assert.doesNotMatch(html, /<link[^>]*rel="stylesheet"/, 'no stylesheet link');
  assert.doesNotMatch(html, /(?:src|href)="[^"]*\.(?:js|css)(?:[?#"][^"]*)?"/, 'no local .js/.css references');
  assert.doesNotMatch(html, /type="module"/, 'no module scripts');
});
