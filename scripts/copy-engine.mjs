// Copies the single-threaded lite Stockfish build (GPL-3.0) into web/public/engine.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const root = path.dirname(require.resolve('stockfish/package.json', { paths: [process.cwd()] }));
const out = path.resolve(process.cwd(), 'public/engine');
fs.mkdirSync(out, { recursive: true });
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  fs.copyFileSync(path.join(root, 'bin', f), path.join(out, f));
}
fs.copyFileSync(path.join(root, 'Copying.txt'), path.join(out, 'COPYING.txt'));
console.log('engine copied to', out);
