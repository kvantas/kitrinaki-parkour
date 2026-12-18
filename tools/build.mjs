// Release build: bundles the game into one standalone dist/index.html (CSS and JS inlined,
// classic inline script, no module imports), so it opens with a double-click from file://.
// Usage: npm run build  (or node tools/build.mjs)

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = rel => path.join(root, rel);

const CSS_TAG = '<link rel="stylesheet" href="css/style.css">';
const JS_TAG = '<script type="module" src="src/main.js"></script>';

export async function build() {
  const bundle = await esbuild.build({
    entryPoints: [file('src/main.js')],
    bundle: true,
    format: 'iife',
    minify: true,
    target: 'es2020',
    write: false,
    legalComments: 'none',
  });
  const js = bundle.outputFiles[0].text;

  const css = (await esbuild.transform(await readFile(file('css/style.css'), 'utf8'), {
    loader: 'css',
    minify: true,
  })).code;

  let html = await readFile(file('index.html'), 'utf8');
  if (!html.includes(CSS_TAG)) throw new Error(`build: stylesheet tag not found in index.html: ${CSS_TAG}`);
  if (!html.includes(JS_TAG)) throw new Error(`build: script tag not found in index.html: ${JS_TAG}`);

  // Function replacers: the code may contain "$&", "$1" and similar sequences.
  // Escape "</script" so the inline script cannot end early.
  const inlineJs = js.replace(/<\/script/gi, '<\\/script');
  html = html.replace(CSS_TAG, () => `<style>${css}</style>`)
             .replace(JS_TAG, () => `<script>${inlineJs}</script>`);

  const out = file('dist/index.html');
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, html, 'utf8');
  const kb = Buffer.byteLength(html, 'utf8') / 1024;
  console.log(`dist/index.html: ${kb.toFixed(1)} KB`);
  return { path: out, bytes: Buffer.byteLength(html, 'utf8') };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build().catch(err => {
    console.error(err.message ?? err);
    process.exit(1);
  });
}
