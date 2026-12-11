// Glicko-2 (Glickman, 2012) — one rating period per game ("instant" updates, like lichess).
export interface Glicko {
  rating: number; // Glicko scale (1500 default)
  rd: number; // rating deviation (350 default)
  vol: number; // volatility (0.06 default)
}

export const GLICKO_DEFAULT: Glicko = { rating: 1500, rd: 350, vol: 0.06 };
const TAU = 0.75;
const SCALE = 173.7178;
const MIN_RD = 45;
const MAX_RD = 350;
export const PROVISIONAL_RD = 110;

/** score: 1 win, 0.5 draw, 0 loss (from `player`'s perspective) */
export function glickoUpdate(player: Glicko, opponent: Glicko, score: number): Glicko {
  const mu = (player.rating - 1500) / SCALE;
  const phi = player.rd / SCALE;
  const muJ = (opponent.rating - 1500) / SCALE;
  const phiJ = opponent.rd / SCALE;

  const g = 1 / Math.sqrt(1 + (3 * phiJ * phiJ) / (Math.PI * Math.PI));
  const E = 1 / (1 + Math.exp(-g * (mu - muJ)));
  const v = 1 / (g * g * E * (1 - E));
  const delta = v * g * (score - E);

  // volatility (Illinois algorithm)
  const a = Math.log(player.vol * player.vol);
  const f = (x: number) => {
    const ex = Math.exp(x);
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * Math.pow(phi * phi + v + ex, 2)) - (x - a) / (TAU * TAU);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * TAU) < 0) k++;
    B = a - k * TAU;
  }
  let fA = f(A);
  let fB = f(B);
  for (let i = 0; i < 100 && Math.abs(B - A) > 1e-6; i++) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA = fA / 2;
    }
    B = C;
    fB = fC;
  }
  const vol = Math.exp(A / 2);

  const phiStar = Math.sqrt(phi * phi + vol * vol);
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muNew = mu + phiNew * phiNew * g * (score - E);

  return {
    rating: Math.max(100, muNew * SCALE + 1500),
    rd: Math.min(MAX_RD, Math.max(MIN_RD, phiNew * SCALE)),
    vol: Math.min(0.1, vol),
  };
}

/** RD grows with inactivity: one step per `days` (c^2 * t), capped at 350. */
export function decayRd(rd: number, vol: number, days: number): number {
  if (days <= 0) return rd;
  const phi = rd / SCALE;
  const periods = days; // one rating period per day
  return Math.min(MAX_RD, Math.sqrt(phi * phi + vol * vol * periods) * SCALE);
}

/** Expected score of a vs b (Glicko-1 style, for matchmaking / UI) */
export function expectedScore(a: Glicko, b: Glicko): number {
  const q = Math.log(10) / 400;
  const g = 1 / Math.sqrt(1 + (3 * q * q * b.rd * b.rd) / (Math.PI * Math.PI));
  return 1 / (1 + Math.pow(10, (-g * (a.rating - b.rating)) / 400));
}
