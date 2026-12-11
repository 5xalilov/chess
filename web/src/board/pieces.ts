// Piece images, FEN parsing and small square helpers shared by the board.
import type { UserSettings } from '@shohmat/shared';

export type PieceSet = UserSettings['pieceSet'];
export type PieceCode =
  | 'wK' | 'wQ' | 'wR' | 'wB' | 'wN' | 'wP'
  | 'bK' | 'bQ' | 'bR' | 'bB' | 'bN' | 'bP';

export const PIECE_CODES: PieceCode[] = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
export const PIECE_SETS: PieceSet[] = ['cburnett', 'merida', 'chessnut', 'fantasy'];

const FILES = 'abcdefgh';

function baseUrl(): string {
  let base = '/';
  try {
    base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  } catch {
    /* not running under vite */
  }
  return base.endsWith('/') ? base : base + '/';
}

/** URL of a piece image, e.g. pieceUrl('cburnett', 'wK') → "/pieces/cburnett/wK.svg". */
export function pieceUrl(set: PieceSet, code: PieceCode | string): string {
  return `${baseUrl()}pieces/${set}/${code}.svg`;
}

const preloaded = new Set<string>();
/** Warm the browser cache for a whole piece set (no-op outside the browser). */
export function preloadPieceSet(set: PieceSet): void {
  if (typeof Image === 'undefined' || preloaded.has(set)) return;
  preloaded.add(set);
  for (const c of PIECE_CODES) {
    const img = new Image();
    img.decoding = 'async';
    img.src = pieceUrl(set, c);
  }
}

/** Parses the placement field of a FEN into square → piece code. Tolerates malformed input. */
export function parsePlacement(fen: string): Map<string, PieceCode> {
  const out = new Map<string, PieceCode>();
  const placement = (fen || '').trim().split(/\s+/)[0] ?? '';
  const rows = placement.split('/');
  for (let r = 0; r < 8 && r < rows.length; r++) {
    let file = 0;
    for (const ch of rows[r]) {
      if (file > 7) break;
      if (ch >= '1' && ch <= '8') {
        file += ch.charCodeAt(0) - 48;
        continue;
      }
      const lower = ch.toLowerCase();
      if (!'kqrbnp'.includes(lower)) continue;
      const color = ch === lower ? 'b' : 'w';
      out.set(FILES[file] + String(8 - r), (color + lower.toUpperCase()) as PieceCode);
      file++;
    }
  }
  return out;
}

/** Side to move from a FEN ("w" when missing). */
export function fenTurn(fen: string): 'w' | 'b' {
  return (fen || '').trim().split(/\s+/)[1] === 'b' ? 'b' : 'w';
}

export function isSquare(s: string | null | undefined): s is string {
  return !!s && /^[a-h][1-8]$/.test(s);
}

export function fileIndex(sq: string): number {
  return sq.charCodeAt(0) - 97;
}
export function rankIndex(sq: string): number {
  return sq.charCodeAt(1) - 49;
}
export function squareAt(file: number, rank: number): string | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return FILES[file] + String(rank + 1);
}

/** Display column/row (0..7, row 0 at the top) of a square for the given orientation. */
export function squareToView(sq: string, orientation: 'white' | 'black'): { col: number; row: number } {
  const f = fileIndex(sq);
  const r = rankIndex(sq);
  return orientation === 'white' ? { col: f, row: 7 - r } : { col: 7 - f, row: r };
}

export function viewToSquare(col: number, row: number, orientation: 'white' | 'black'): string | null {
  if (col < 0 || col > 7 || row < 0 || row > 7) return null;
  return orientation === 'white' ? squareAt(col, 7 - row) : squareAt(7 - col, row);
}

export function isLightSquare(sq: string): boolean {
  return (fileIndex(sq) + rankIndex(sq)) % 2 === 1;
}

export const ALL_SQUARES: string[] = (() => {
  const s: string[] = [];
  for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) s.push(FILES[f] + String(r + 1));
  return s;
})();
