// Bot opponents (Stockfish-driven on the client). Names are i18n keys on the web side: `bot.<key>`.
export interface BotProfile {
  level: number; // 1..8
  key: 'piyoda' | 'ot' | 'fil' | 'rux' | 'farzin' | 'shoh' | 'usta' | 'shohmatbot';
  elo: number; // nominal strength shown in the UI and stored as the bot's rating in game records
}

export const BOTS: BotProfile[] = [
  { level: 1, key: 'piyoda', elo: 400 },
  { level: 2, key: 'ot', elo: 700 },
  { level: 3, key: 'fil', elo: 1000 },
  { level: 4, key: 'rux', elo: 1300 },
  { level: 5, key: 'farzin', elo: 1600 },
  { level: 6, key: 'shoh', elo: 2000 },
  { level: 7, key: 'usta', elo: 2400 },
  { level: 8, key: 'shohmatbot', elo: 3000 },
];

export function botByLevel(level: number): BotProfile | undefined {
  return BOTS.find((b) => b.level === level);
}
