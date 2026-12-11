// Wire protocol between web (Telegram Mini App) and server.
// REST: JSON over HTTP under /api. Realtime: WebSocket at /ws?token=<session token>.
// All times are milliseconds unless the field name says otherwise.

import type {
  Classification, Color, GameResult, GameStatus, RatingCategory, Termination, TimeControl,
} from './chess-types.js';

// ───────────────────────── Users & ratings ─────────────────────────

export interface RatingView {
  rating: number; // rounded Glicko-2 rating
  rd: number; // rounded rating deviation
  provisional: boolean; // rd > 110 → show "1500?"
  games: number;
  wins: number;
  losses: number;
  draws: number;
  best: number; // best rating ever reached (after >= 1 game), else current
}

export interface PublicUser {
  id: number; // Telegram user id (dev users get ids >= 1e15)
  name: string; // display name (first + last)
  username: string | null; // Telegram @username without "@"
  photoUrl: string | null;
  ratings: Record<RatingCategory, RatingView>;
  online: boolean;
  lastSeen: number; // epoch ms
  createdAt: number;
}

export type Lang = 'uz' | 'ru' | 'en';

export interface UserSettings {
  lang: Lang | null; // null → detect from Telegram language_code
  boardTheme: 'green' | 'brown' | 'blue' | 'gray' | 'purple';
  pieceSet: 'cburnett' | 'merida' | 'chessnut' | 'fantasy';
  sound: boolean;
  haptics: boolean;
  showLegal: boolean;
  coordinates: boolean;
  premoves: boolean;
  autoQueen: boolean;
  confirmResign: boolean;
  animation: 'none' | 'fast' | 'normal'; // normal = 180 ms (design system), fast = 90 ms
}

export const DEFAULT_SETTINGS: UserSettings = {
  lang: null,
  boardTheme: 'green',
  pieceSet: 'cburnett',
  sound: true,
  haptics: true,
  showLegal: true,
  coordinates: true,
  premoves: true,
  autoQueen: false,
  confirmResign: true,
  animation: 'normal',
};

export interface Me extends PublicUser {
  settings: UserSettings;
  languageCode: string | null; // from Telegram
  friendsCount: number;
}

export interface FriendEntry {
  user: PublicUser;
  since: number;
  /** id of a live game this friend is currently playing, if any (for spectating) */
  playingGameId: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  user: PublicUser;
  rating: number;
  /** scope=weekly: rating points gained in the last 7 days; otherwise games played */
  value: number;
}

export type LeaderboardScope = 'global' | 'friends' | 'weekly';

export interface LeaderboardResponse {
  category: RatingCategory;
  scope: LeaderboardScope;
  entries: LeaderboardEntry[]; // top 100
  me: LeaderboardEntry | null; // the requesting user's own row (even if outside top 100)
}

export interface RatingPoint {
  at: number;
  rating: number;
}

export interface ProfileResponse {
  user: PublicUser;
  isFriend: boolean;
  history: Record<RatingCategory, RatingPoint[]>; // last 100 points each
  recentGames: GameSummary[]; // last 20
  botStats: { level: number; wins: number; losses: number; draws: number }[];
}

// ───────────────────────── Games ─────────────────────────

export interface PlayerInfo {
  id: number; // user id; for bot games the bot side has id 0
  name: string;
  username: string | null;
  photoUrl: string | null;
  rating: number; // rating at game start (bot: bot's nominal Elo)
  provisional: boolean;
  ratingDiff: number | null; // filled when a rated game ends
  bot?: { level: number } | null;
}

export interface GameState {
  id: string;
  kind: 'online' | 'bot';
  white: PlayerInfo;
  black: PlayerInfo;
  tc: TimeControl | null; // null = untimed (bot games only)
  rated: boolean;
  category: RatingCategory | null;
  initialFen: string; // always the standard start position for online games
  moves: string[]; // UCI, e.g. "e2e4", "e7e8q"
  sans: string[]; // SAN for each move (server computed)
  /** remaining clock after each move (ms), same length as moves; empty for untimed */
  moveClocks: number[];
  clocks: { w: number; b: number }; // remaining ms at `serverTime` (not counting the running side's current think time)
  /** whose clock is running now (null before both first moves / when ended) */
  running: Color | null;
  lastMoveAt: number; // server epoch ms of the last move (or start)
  serverTime: number; // server epoch ms when this snapshot was produced
  status: GameStatus;
  result: GameResult;
  termination: Termination | null;
  drawOffer: Color | null; // side that currently offers a draw
  rematchOffer: Color | null;
  rematchGameId: string | null; // set when the rematch started
  /** connection state of each player (for "opponent left" UI) */
  connected: { w: boolean; b: boolean };
  /** when the opponent disconnected (epoch ms), so the UI can count down the claim timer */
  disconnectedAt: { w: number | null; b: number | null };
  startedAt: number;
  endedAt: number | null;
  opening: { eco: string; name: string } | null;
}

export interface GameSummary {
  id: string;
  kind: 'online' | 'bot';
  white: PlayerInfo;
  black: PlayerInfo;
  tc: TimeControl | null;
  rated: boolean;
  category: RatingCategory | null;
  result: GameResult;
  termination: Termination | null;
  moveCount: number; // plies
  startedAt: number;
  endedAt: number | null;
  hasAnalysis: boolean;
  opening: { eco: string; name: string } | null;
}

export interface GameRecord extends GameSummary {
  initialFen: string;
  moves: string[];
  sans: string[];
  moveClocks: number[];
  pgn: string;
  analysis: StoredAnalysis | null;
}

/** Analysis computed on the client (Stockfish WASM) and cached on the server. */
export interface StoredAnalysis {
  version: 1;
  depth: number;
  /** eval before each ply i (index 0 = start position) from WHITE's view; length = plies + 1 */
  evals: EvalScore[];
  /** best move (UCI) in the position before each ply; length = plies + 1 (last may be null at game end) */
  bestMoves: (string | null)[];
  /** classification for each ply; length = plies */
  classifications: Classification[];
  accuracy: { w: number; b: number }; // 0..100
  /** estimated performance rating per side, from accuracy */
  estimatedRating: { w: number; b: number };
}

export type EvalScore = { cp: number } | { mate: number }; // mate: +N white mates in N, -N black mates in N; mate 0 = side to move is mated

export interface Challenge {
  id: string;
  from: PublicUser;
  /** null = open challenge (anyone with the link may accept) */
  toUserId: number | null;
  tc: TimeControl;
  rated: boolean;
  /** color the CHALLENGER gets */
  color: Color | 'random';
  createdAt: number;
  expiresAt: number;
  status: 'open' | 'accepted' | 'declined' | 'cancelled' | 'expired';
  gameId: string | null; // set once accepted
}

// ───────────────────────── REST endpoints ─────────────────────────
// Every request except /api/auth* needs header  Authorization: Bearer <token>.
// Errors: HTTP 4xx/5xx with body ApiError.

export interface ApiError {
  error: string; // machine code, e.g. "unauthorized", "not_found", "bad_request"
  message?: string;
}

/** POST /api/auth  body: { initData } — Telegram WebApp initData string (validated server-side) */
export interface AuthRequest {
  initData: string;
}
/** POST /api/auth/dev body: { name } — only when server env DEV_AUTH=1 (browser testing without Telegram) */
export interface DevAuthRequest {
  name: string;
}
export interface AuthResponse {
  token: string;
  me: Me;
  /** Telegram start_param that the server parsed out of initData (deep link), if any */
  startParam: string | null;
}

// GET  /api/config                       → PublicConfig   (no auth)
export interface PublicConfig {
  botUsername: string | null; // for share links t.me/<bot>/<app>?startapp=...
  appShortName: string | null; // Mini App short name configured in BotFather
  devAuth: boolean;
  version: string;
}
// GET  /api/me                           → Me
// PATCH /api/me/settings  body Partial<UserSettings> → Me
// GET  /api/users/:id                    → ProfileResponse
// GET  /api/users/:id/games?before=<epochMs>&limit=20&kind=online|bot  → GameSummary[]
// GET  /api/users/search?q=<text>        → PublicUser[]  (name or @username, max 20)
// GET  /api/games/:id                    → GameRecord   (finished games; ongoing → GameState via WS)
// GET  /api/games/live/:id               → GameState    (ongoing game snapshot, for spectators)
// PUT  /api/games/:id/analysis body StoredAnalysis → { ok: true }  (only participants; validated shape)
// POST /api/bot-games  body BotGameUpload → GameSummary  (stores a finished bot game, unrated)
export interface BotGameUpload {
  level: number; // 1..8
  userColor: Color;
  moves: string[]; // UCI from the standard start position (server re-validates & computes SAN/result)
  result: GameResult; // claimed; server verifies when decidable from the position (mate/stalemate)
  termination: Termination;
  tc: TimeControl | null;
  moveClocks?: number[];
  startedAt: number;
}
// GET  /api/leaderboard?category=blitz&scope=global|friends|weekly → LeaderboardResponse
// GET  /api/friends                      → FriendEntry[]
// POST /api/friends  body { userId }     → FriendEntry
// DELETE /api/friends/:id                → { ok: true }
// GET  /api/challenges/:id               → Challenge
// GET  /api/stats                        → { online: number; playing: number; seeking: Record<string, number> }

// ───────────────────────── WebSocket messages ─────────────────────────
// Client connects to  wss://<host>/ws?token=<token>. Server sends "hello" first.
// Client should send {t:"ping"} every 20 s; server answers "pong" (and uses it for presence).

export type ClientMsg =
  | { t: 'ping' }
  | { t: 'seek'; tc: TimeControl; rated: boolean }
  | { t: 'seek.cancel' }
  | { t: 'challenge.create'; tc: TimeControl; rated: boolean; color: Color | 'random'; toUserId: number | null }
  | { t: 'challenge.accept'; id: string }
  | { t: 'challenge.decline'; id: string }
  | { t: 'challenge.cancel'; id: string }
  | { t: 'game.join'; id: string } // subscribe as player or spectator → server replies game.state
  | { t: 'game.leave'; id: string } // unsubscribe (spectators)
  | { t: 'game.move'; id: string; uci: string; ply: number } // ply = moves.length before this move (dedupe/out-of-sync guard)
  | { t: 'game.resign'; id: string }
  | { t: 'game.abort'; id: string } // allowed until both sides have moved
  | { t: 'game.draw'; id: string; action: 'offer' | 'accept' | 'decline' }
  | { t: 'game.rematch'; id: string; action: 'offer' | 'accept' | 'decline' }
  | { t: 'game.claim'; id: string } // claim victory after opponent has been disconnected >= CLAIM_AFTER_MS
  | { t: 'game.react'; id: string; emoji: Reaction };

export const REACTIONS = ['👍', '👏', '😮', '😅', '🤝', '🔥'] as const;
export type Reaction = (typeof REACTIONS)[number];

export const CLAIM_AFTER_MS = 30_000; // opponent disconnected this long → you may claim
export const FIRST_MOVE_TIMEOUT_MS = 30_000; // no first move within this (once both joined) → game aborted
export const JOIN_TIMEOUT_MS = 180_000; // accepted challenge but other side never connects → aborted

export type ServerMsg =
  | { t: 'hello'; me: Me; serverTime: number; activeGameId: string | null }
  | { t: 'pong'; serverTime: number }
  | { t: 'seek.waiting'; tc: TimeControl; rated: boolean; since: number }
  | { t: 'seek.cancelled' }
  | { t: 'challenge.created'; challenge: Challenge }
  | { t: 'challenge.incoming'; challenge: Challenge } // a friend challenged you
  | { t: 'challenge.declined'; id: string }
  | { t: 'challenge.cancelled'; id: string }
  | { t: 'game.start'; game: GameState } // sent to both players when a game is created (navigate to it)
  | { t: 'game.state'; game: GameState } // full snapshot (after join / reconnect / any offer change)
  | {
      t: 'game.move';
      id: string;
      uci: string;
      san: string;
      ply: number; // index of this move (0-based)
      fen: string; // position after the move
      clocks: { w: number; b: number }; // remaining after the move
      running: Color | null;
      serverTime: number;
    }
  | {
      t: 'game.end';
      id: string;
      result: GameResult;
      termination: Termination;
      ratingDiff: { w: number | null; b: number | null };
      ratings: { w: number; b: number }; // ratings after the game
      game: GameState;
    }
  | { t: 'game.offer'; id: string; kind: 'draw' | 'rematch'; by: Color | null } // by=null → offer withdrawn/declined
  | { t: 'game.connection'; id: string; color: Color; connected: boolean; at: number }
  | { t: 'game.react'; id: string; color: Color; emoji: Reaction }
  | { t: 'presence'; userId: number; online: boolean }
  | { t: 'error'; code: string; message: string; ref?: string };
