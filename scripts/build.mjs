// Verified build: copies the app and vendors transformers.js + ONNX Runtime into /vendor so the live site
// loads no third-party scripts. Runs in GitHub Actions after `npm audit signatures`.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const OUT = '_site';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'vendor', 'ort'), { recursive: true });

for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'README.md', 'SECURITY.md', '.nojekyll']) if (fs.existsSync(f)) fs.copyFileSync(f, path.join(OUT, f));
for (const d of ['js', 'workers', 'icons']) fs.cpSync(d, path.join(OUT, d), { recursive: true });

const pkgVer = p => JSON.parse(fs.readFileSync(path.join(p, 'package.json'), 'utf8')).version;
const tfRoot = 'node_modules/@huggingface/transformers';
const ortRoot = ['node_modules/@huggingface/transformers/node_modules/onnxruntime-web', 'node_modules/onnxruntime-web'].find(p => fs.existsSync(path.join(p, 'dist')));
if (!ortRoot) throw new Error('onnxruntime-web not found');

// One self-contained ES module (transformers.js + ONNX Runtime JS), served from this origin.
await build({
  stdin: { contents: "export * from '@huggingface/transformers';", resolveDir: process.cwd(), loader: 'js' },
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true,
  outfile: path.join(OUT, 'vendor', 'transformers.js'), legalComments: 'linked', logLevel: 'info'
});

// ONNX Runtime WebAssembly binaries and their loader modules.
let n = 0;
for (const f of fs.readdirSync(path.join(ortRoot, 'dist'))) {
  if (/^ort-wasm.*\.(wasm|mjs)$/.test(f)) { fs.copyFileSync(path.join(ortRoot, 'dist', f), path.join(OUT, 'vendor', 'ort', f)); n++; }
}
if (!n) throw new Error('no ONNX Runtime wasm files found');

// Integrity manifest (SHA-384) for everything vendored, published with the site.
const files = {};
const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
  const p = path.join(d, e.name);
  if (e.isDirectory()) walk(p);
  else files[path.relative(OUT, p)] = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(p)).digest('base64');
});
walk(path.join(OUT, 'vendor'));
fs.writeFileSync(path.join(OUT, 'vendor', 'integrity.json'), JSON.stringify({
  generated: new Date().toISOString(),
  packages: { '@huggingface/transformers': pkgVer(tfRoot), 'onnxruntime-web': pkgVer(ortRoot) },
  files
}, null, 2));
console.log(`Vendored transformers.js ${pkgVer(tfRoot)} + onnxruntime-web ${pkgVer(ortRoot)} (${n} wasm files)`);
