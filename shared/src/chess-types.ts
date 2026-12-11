// Core chess / game domain types shared by server and web.

export type Color = 'w' | 'b';
export type Square = string; // "e4"

export interface TimeControl {
  /** initial time, seconds */
  initial: number;
  /** increment per move, seconds */
  increment: number;
}

export type RatingCategory = 'bullet' | 'blitz' | 'rapid';
export const RATING_CATEGORIES: RatingCategory[] = ['bullet', 'blitz', 'rapid'];

/** Estimated game duration = initial + 40 * increment (seconds), like lichess. */
export function categoryOf(tc: TimeControl): RatingCategory {
  const est = tc.initial + 40 * tc.increment;
  if (est < 180) return 'bullet';
  if (est < 600) return 'blitz';
  return 'rapid';
}

export function tcKey(tc: TimeControl): string {
  return `${tc.initial / 60}+${tc.increment}`;
}

/** Parses "3+2" (minutes+seconds). Returns null when malformed / out of range. */
export function parseTcKey(key: string): TimeControl | null {
  const m = /^(\d+(?:\.\d+)?)\+(\d+)$/.exec(key.trim());
  if (!m) return null;
  const initial = Math.round(parseFloat(m[1]) * 60);
  const increment = parseInt(m[2], 10);
  if (!isValidTc({ initial, increment })) return null;
  return { initial, increment };
}

export function isValidTc(tc: TimeControl): boolean {
  return (
    Number.isInteger(tc.initial) && Number.isInteger(tc.increment) &&
    tc.initial >= 30 && tc.initial <= 180 * 60 && tc.increment >= 0 && tc.increment <= 180
  );
}

/** Presets shown in the UI (minutes+increment). */
export const TIME_CONTROL_PRESETS: { key: string; tc: TimeControl }[] = [
  '1+0', '2+1', '3+0', '3+2', '5+0', '5+3', '10+0', '10+5', '15+10', '30+0',
].map((key) => ({ key, tc: parseTcKey(key)! }));

export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*';

export type Termination =
  | 'checkmate'
  | 'resign'
  | 'timeout'
  | 'stalemate'
  | 'insufficient'
  | 'threefold'
  | 'fifty'
  | 'agreement'
  | 'timeout_insufficient' // flagged, but opponent cannot mate -> draw
  | 'abandon' // opponent left; victory claimed
  | 'abort'; // game aborted before both sides moved -> no result, unrated

export type GameStatus = 'waiting' | 'playing' | 'ended';

/** Move classifications produced by analysis (web/src/engine/analysis.ts). */
export type Classification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'
  | 'forced';

export const CLASSIFICATION_ORDER: Classification[] = [
  'brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced', 'inaccuracy', 'mistake', 'miss', 'blunder',
];

/** End-of-game badges placed on kings (design system "o'yin natijasi"). */
export type ResultBadge =
  | 'winner'
  | 'checkmate_white'
  | 'checkmate_black'
  | 'resign_white'
  | 'resign_black'
  | 'timeout_white'
  | 'timeout_black'
  | 'draw_white'
  | 'draw_black';
