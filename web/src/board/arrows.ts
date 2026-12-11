// Arrow geometry in a 100-unit board viewBox (one square = 12.5 units).
// Port of the measured reference geometry: shaft 2.75 wide, head 6.5 wide and 4.5 long,
// the arrow starts 4.5 units away from the origin square centre and the tip ends at the
// destination centre. Knight moves are drawn as an "L": long leg first, then the short one.

export type ArrowColorName = 'yellow' | 'green' | 'red' | 'blue';

export const ARROW_RGB: Record<ArrowColorName, string> = {
  yellow: 'rgb(255,170,0)',
  green: 'rgb(159,207,63)',
  red: 'rgb(248,85,63)',
  blue: 'rgb(72,193,249)',
};
/** 0.8 × 0.8 as measured. */
export const ARROW_OPACITY = 0.64;

export type Point = [number, number];

const SQ = 12.5;

function viewIndex(sq: string, orientation: 'white' | 'black'): { c: number; r: number } {
  const files = orientation === 'white' ? 'abcdefgh' : 'hgfedcba';
  const ranks = orientation === 'white' ? '87654321' : '12345678';
  return { c: files.indexOf(sq[0]), r: ranks.indexOf(sq[1]) };
}

export function isKnightJump(from: string, to: string): boolean {
  const df = Math.abs(from.charCodeAt(0) - to.charCodeAt(0));
  const dr = Math.abs(from.charCodeAt(1) - to.charCodeAt(1));
  return (df === 1 && dr === 2) || (df === 2 && dr === 1);
}

/** Polygon of an arrow from `from` to `to` in board viewBox coordinates (0..100). */
export function arrowPoints(from: string, to: string, orientation: 'white' | 'black' = 'white'): Point[] {
  const a = viewIndex(from, orientation);
  const b = viewIndex(to, orientation);
  if (a.c < 0 || a.r < 0 || b.c < 0 || b.r < 0) return [];
  const cx = a.c * SQ + SQ / 2;
  const cy = a.r * SQ + SQ / 2;
  const dx = (b.c - a.c) * SQ;
  const dy = (b.r - a.r) * SQ;
  if (dx === 0 && dy === 0) return [];
  let th: number;
  let pts: Point[];
  const adc = Math.abs(b.c - a.c);
  const adr = Math.abs(b.r - a.r);
  if ((adc === 1 && adr === 2) || (adc === 2 && adr === 1)) {
    // knight: long leg first, then the short one
    const L: Point = Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy];
    th = Math.atan2(-L[0], L[1]);
    const shortLeg: Point = [dx - L[0], dy - L[1]];
    pts = [
      [-1.375, 4.5], [-1.375, 26.375], [8, 26.375], [8, 28.25], [12.5, 25],
      [8, 21.75], [8, 23.625], [1.375, 23.625], [1.375, 4.5],
    ];
    if (shortLeg[0] * Math.cos(th) + shortLeg[1] * Math.sin(th) < 0) {
      pts = pts.map(([x, y]) => [-x, y] as Point);
    }
  } else {
    th = Math.atan2(-dx, dy);
    const len = Math.hypot(dx, dy);
    pts = [
      [-1.375, 4.5], [-1.375, len - 4.5], [-3.25, len - 4.5], [0, len],
      [3.25, len - 4.5], [1.375, len - 4.5], [1.375, 4.5],
    ];
  }
  const cs = Math.cos(th);
  const sn = Math.sin(th);
  return pts.map(([x, y]) => [cx + x * cs - y * sn, cy + x * sn + y * cs] as Point);
}

/** SVG `points` attribute for a polygon (rounded to 3 decimals). */
export function pointsAttr(pts: Point[]): string {
  return pts.map(([x, y]) => `${+x.toFixed(3)},${+y.toFixed(3)}`).join(' ');
}
