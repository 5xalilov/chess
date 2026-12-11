import { describe, expect, it } from 'vitest';
import { GLICKO_DEFAULT, glickoUpdate } from './glicko2.js';

describe('glicko2', () => {
  it('matches the Glickman paper example (single game approx)', () => {
    // paper: player 1500/200/0.06 vs 1400/30 win
    const r = glickoUpdate({ rating: 1500, rd: 200, vol: 0.06 }, { rating: 1400, rd: 30, vol: 0.06 }, 1);
    expect(r.rating).toBeGreaterThan(1540);
    expect(r.rating).toBeLessThan(1580);
    expect(r.rd).toBeLessThan(200);
  });
  it('is symmetric-ish for new players', () => {
    const w = glickoUpdate(GLICKO_DEFAULT, GLICKO_DEFAULT, 1);
    const l = glickoUpdate(GLICKO_DEFAULT, GLICKO_DEFAULT, 0);
    expect(Math.round(w.rating - 1500)).toBe(Math.round(1500 - l.rating));
    const d = glickoUpdate(GLICKO_DEFAULT, GLICKO_DEFAULT, 0.5);
    expect(Math.abs(d.rating - 1500)).toBeLessThan(0.001);
  });
});
