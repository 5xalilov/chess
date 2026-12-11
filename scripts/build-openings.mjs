// Builds web/src/data/openings.json from the lichess chess-openings TSV (CC0).
// Key: position EPD (first 4 FEN fields) -> [eco, name]. Also a set of "book" EPDs.
import fs from 'node:fs';
import { Chess } from 'chess.js';
const src = process.argv[2];
const out = {}, named = {}, prefix = {};
for (const line of fs.readFileSync(src, 'utf8').split('\n')) {
  const [eco, name, pgn] = line.split('\t');
  if (!pgn || eco === 'eco') continue;
  const c = new Chess();
  const sans = pgn.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/);
  try { for (const s of sans) c.move(s); } catch { continue; }
  named[c.fen().split(' ').slice(0, 4).join(' ')] = [eco, name];
  // every prefix position of a named line is "book" too
  const h = c.history(); const p = new Chess();
  for (const m of h) { p.move(m); const k = p.fen().split(' ').slice(0, 4).join(' '); if (!prefix[k] || prefix[k][2] > h.length) prefix[k] = [eco, name, h.length]; }
}
for (const [k, v] of Object.entries(prefix)) out[k] = named[k] ?? [v[0], v[1]];
fs.writeFileSync(process.argv[3], JSON.stringify(out));
console.log(Object.keys(out).length, 'positions');
