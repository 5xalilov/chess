# ShohmatBot — technical specification

A Telegram Mini App (WebApp) for chess with an iOS-like UI, plus the Telegram bot that launches it.
Users play online with friends (invite links / direct challenges / quick pairing), play against Stockfish bots,
analyse their games (move classifications, accuracy, eval graph, engine lines) and collect Glicko-2 ratings
in Bullet / Blitz / Rapid with leaderboards (global, friends, weekly).

UI language: **Uzbek (Latin) first**, plus Russian and English (auto from Telegram `language_code`, overridable).

## Repository layout (npm workspaces, Node 22, TypeScript everywhere)

```
shared/      @shohmat/shared — protocol types, time controls, Glicko-2, bot list   (DONE, do not change lightly)
server/      @shohmat/server — HTTP + WebSocket + SQLite + Telegram bot (single process)
web/         @shohmat/web    — Vite + Preact Mini App
brand/       logo sources and renders
docs/        SPEC.md (this), DESIGN.md (design system), CREDITS.md
scripts/     build helpers (openings, engine copy)
```

Installed dependencies (do NOT add new npm packages; everything needed is here):
* root dev: typescript 5, vitest, tsx, @types/node
* shared: chess.js
* server: chess.js, ws, better-sqlite3, grammy (+ @types/ws, @types/better-sqlite3)
* web: preact (v11, hooks from `preact/hooks`), chess.js, stockfish (engine files copied to `web/public/engine/`
  by `scripts/copy-engine.mjs`: `stockfish-19-lite-single.js` + `.wasm`, used as a classic Web Worker:
  `new Worker('/engine/stockfish-19-lite-single.js')` — it locates its `.wasm` next to itself),
  vite, @preact/preset-vite, @playwright/test.

Import shared code as `import { ... } from '@shohmat/shared'`. Relative imports inside packages use `.js`
suffixes or none (Bundler resolution; both work with tsx and vite).

## Environment variables (server)

| Var | Meaning |
|---|---|
| `PORT` | HTTP port (default 8080) |
| `BOT_TOKEN` | Telegram bot token. When missing, the bot is not started and initData cannot be validated (only dev auth works) |
| `WEBAPP_URL` | Public HTTPS URL of the Mini App (e.g. `https://chess.example.com`) |
| `BOT_USERNAME` | e.g. `shohmatbot` (without @). If missing and BOT_TOKEN present, fetched via getMe |
| `APP_SHORT_NAME` | Mini App short name from BotFather (`/newapp`), e.g. `play`; used for `t.me/<bot>/<app>?startapp=` links |
| `SESSION_SECRET` | HMAC secret for session tokens (default: derived from BOT_TOKEN, or random per process in dev) |
| `DATABASE_PATH` | SQLite file (default `./data/shohmat.db`) |
| `DEV_AUTH` | `1` → enables `POST /api/auth/dev` (browser testing without Telegram). Never enable in production |
| `WEBHOOK_URL` | optional; if set the bot uses webhook `POST /tg/webhook/<secret>` instead of long polling |
| `STATIC_DIR` | built web app to serve (default `../web/dist` relative to server package) |

## Deep links (`start_param`)

`startapp` / `/start` payloads (Telegram allows `[A-Za-z0-9_-]{1,64}`):
* `c_<challengeId>` — open/accept a challenge
* `g_<gameId>` — open a game (live → board, finished → analysis)
* `u_<userId>` — open a profile (and offer "add friend")

Share link format: `https://t.me/<BOT_USERNAME>/<APP_SHORT_NAME>?startapp=c_<id>`; if APP_SHORT_NAME is unknown,
fall back to `https://t.me/<BOT_USERNAME>?start=c_<id>` (bot replies with a WebApp button carrying the payload
in the URL hash: `WEBAPP_URL/#/start/c_<id>`). The web app must therefore read the start param from
`Telegram.WebApp.initDataUnsafe.start_param` **or** from the hash route `#/start/<param>`.

## Server (`server/src`)

Single Node process: `node:http` server → REST (`/api/*`), WebSocket (`/ws`, via `ws` in noServer mode),
static files (STATIC_DIR, SPA fallback to index.html, correct MIME incl. `application/wasm`, long cache for
hashed `/assets/*`, `no-cache` for index.html), optional Telegram webhook route. Graceful shutdown.

Suggested modules: `index.ts` (wiring), `config.ts`, `db.ts` (schema + migrations + queries),
`auth.ts` (initData validation + session tokens), `http.ts` (tiny router + JSON helpers + static),
`api.ts` (REST handlers), `ws.ts` (connections, presence, message dispatch, rate limiting),
`games.ts` (GameManager: live games, clocks, results), `matchmaking.ts`, `challenges.ts`,
`ratings.ts` (Glicko-2 application, history, leaderboards), `bot.ts` (grammy).

### Auth
* `POST /api/auth {initData}` — validate per Telegram docs: parse as URLSearchParams, remove `hash`,
  sort `key=value` lines alphabetically joined by `\n`, `secret = HMAC_SHA256(key="WebAppData", msg=BOT_TOKEN)`,
  `hash == hex(HMAC_SHA256(key=secret, msg=data_check_string))` with timing-safe compare; reject if
  `auth_date` older than 24 h. Upsert user from the `user` JSON (id, first_name, last_name, username,
  photo_url, language_code). Return `{token, me, startParam}`.
* `POST /api/auth/dev {name}` only if DEV_AUTH=1: deterministic dev user id from the name
  (`1e15 + hash(name) % 1e9`), so the same name logs into the same account.
* Session token: `base64url(userId.expiresAt).base64url(HMAC_SHA256(SESSION_SECRET, payload))`, 30 days.
  Used as `Authorization: Bearer` for REST and `?token=` for WS.

### Database (better-sqlite3, WAL mode)
Tables (suggested): `users`, `ratings (user_id, category, rating, rd, vol, games, wins, losses, draws, best, updated_at)`,
`rating_history (user_id, category, rating, at, game_id)`, `games` (finished + ongoing, see GameRecord),
`friends (user_id, friend_id, created_at)` stored **both directions**, `challenges`.
Ratings start at Glicko 1500/350/0.06; RD decays with inactivity using `decayRd` on read/update.
A rating is `provisional` when rd > 110.

### Games (authoritative server)
* chess.js validates every move; reject illegal / out-of-turn / wrong `ply` (send `error` + fresh `game.state`).
* Clocks: neither clock runs before each side's first move. White's first move starts Black's clock
  (Black's first move then starts the normal flow). Increment added after each move once clocks run.
  Elapsed time = now − lastMoveAt. If a player's time runs out → server ends the game by itself (timer),
  result `timeout`, or `timeout_insufficient` draw if the opponent has insufficient mating material.
* First-move timeout: once both players are connected, if the side to move has not made its first move within
  `FIRST_MOVE_TIMEOUT_MS` the game is aborted. If a player never connects within `JOIN_TIMEOUT_MS` → aborted.
* Abort allowed only until both sides have moved. Abort = no rating change, `result '*'`, termination `abort`.
* Draw offers: a player may offer once per own move; offer is cleared when the offering side's opponent moves
  (lichess style: making a move declines). Auto-draw: stalemate, insufficient material, threefold, fifty-move.
* Disconnect: track per-player connection (any open socket that joined the game). After the opponent is
  disconnected `CLAIM_AFTER_MS`, the present player may `game.claim` → win by `abandon` (rated as a normal loss).
* Rematch: offer/accept → new game with colors swapped, same tc & rated; both receive `game.start`.
* Spectators may `game.join` any live game (gets snapshots + moves, cannot act).
* Reconnect: on `hello`, include `activeGameId` if the user is in a live game; `game.join` returns the full state.
* Every move is persisted (moves + moveClocks) so a crash loses nothing; on startup, any game still `playing`
  is ended as `abort` if < 2 plies, otherwise as a draw-free "adjudicated abort" (`result '*'`, `abort`, unrated).
* Rated games update both players' Glicko-2 ratings in the game's category, write rating_history, and
  `game.end` carries `ratingDiff` and new ratings. Players auto-become friends after a game started from a
  challenge or invite link.
* PGN generated server-side with headers: Event ("ShohmatBot rated blitz game"), Site, Date, White, Black,
  Result, WhiteElo, BlackElo, TimeControl ("180+2"), Termination, ECO/Opening (if known).

### Matchmaking
Seek pool keyed by `tcKey` + rated. Pair with the closest rating whose range overlaps:
range = ±(150 + 50 × secondsWaiting/5), capped at ±600; unrated seeks ignore rating. Random colors
(balance by preferring the color each player had less recently). One seek per user; a seek is cancelled on
disconnect. Users already in a live game cannot seek.

### Challenges
* `challenge.create` with `toUserId` → the target gets `challenge.incoming` on all sockets, and (if BOT_TOKEN)
  a Telegram message from the bot: "<name> sizni shaxmatga chaqirdi (3+2, reytingli)" with an inline
  WebApp button "Qabul qilish" → `startapp`/hash `c_<id>`.
* Open challenge (`toUserId: null`) is accepted by whoever opens the link first (not the creator).
* Expire after 24 h (open) / 10 min (direct). Max 5 open challenges per user (oldest cancelled).
* `GET /api/challenges/:id` returns it so the web app can show an accept screen.

### Leaderboards
`global`: top 100 by rating in the category among users with ≥ 1 game and non-provisional first
(provisional after). `friends`: me + friends. `weekly`: sum of rating diffs in the last 7 days (value),
users with ≥ 1 game that week. Always return `me` row.

### Bot (grammy, same process, only when BOT_TOKEN set)
* `/start [payload]` — greeting (uz/ru/en by language_code) + inline keyboard button `web_app: {url: WEBAPP_URL + hash}`
  "♟ O'ynash". With payload pass it through as `#/start/<payload>`.
* `/play` — same button. `/profile` — text summary of ratings. `/top` — top 10 blitz. `/help`.
* Inline mode (`@shohmatbot` in any chat): results for several time controls (3+2, 5+0, 10+0, 1+0) —
  for each, create (or reuse the user's existing unexpired open inline challenge with that tc) an open challenge
  and return an article with a URL button "Qabul qilish ♟" → share link `c_<id>`. `cache_time: 0, is_personal: true`.
* Set the chat menu button to the Mini App (`setChatMenuButton` with web_app) and bot commands on startup.
* Notifications (best-effort, never crash): direct challenge received; opponent accepted your open challenge
  while you are offline ("O'yin boshlandi — kirish") with a game button.

### Security / robustness
* Never trust the client: validate all WS payloads (shape, lengths, ids), per-connection rate limit
  (e.g. 20 msgs/s burst 40, close on abuse). Max WS payload 16 KB. JSON body limit 256 KB.
* Analysis upload: only participants; validate shape and lengths (evals = plies+1, etc.).
* Escape nothing server-side for HTML (web renders text safely), but strip control chars from names; cap 64 chars.

### Server tests (vitest, `server/test/*.test.ts`)
initData validation (build a valid signed sample in the test), session tokens, clock logic (fake timers),
game flow over a real WS server on an ephemeral port with two dev users (seek → pair → moves → resign →
ratings updated), challenge accept flow, illegal move rejection, abort rules, timeout, leaderboard queries.

## Web (`web/src`)

Preact + TypeScript, no CSS framework: CSS files with custom properties (tokens in DESIGN.md).
Hash router (`#/play`, `#/game/<id>`, …) so the app works on any static host and inside Telegram.

### Module ownership and interfaces

**`web/src/board/`** — the board (owner: board+engine agent)
```ts
// web/src/board/Board.tsx
export type ArrowColor = 'yellow' | 'green' | 'red' | 'blue';
export interface Arrow { from: string; to: string; color: ArrowColor }
export type MarkColor = 'red' | 'green' | 'yellow' | 'blue';
export interface BoardBadge { square: string; kind: Classification | ResultBadge; animate?: boolean; key?: string }
export interface BoardProps {
  fen: string;
  orientation: 'white' | 'black';
  /** which side the user may move pieces for; null = view only */
  movable: 'w' | 'b' | 'both' | null;
  lastMove?: [string, string] | null;
  /** square of a king in check (red glow) */
  check?: string | null;
  arrows?: Arrow[];            // programmatic arrows (engine best move etc.)
  marks?: Record<string, MarkColor>;
  badges?: BoardBadge[];
  /** user drawing (right-click drag; on touch when `drawMode` is true) */
  drawable?: boolean;
  drawMode?: boolean;
  onDrawChange?: (arrows: Arrow[], marks: Record<string, MarkColor>) => void;
  premoves?: boolean;          // allow premove when it is not `movable`'s turn (online games)
  showLegal?: boolean;
  coordinates?: boolean;
  animationMs?: number;        // 180 default
  theme?: UserSettings['boardTheme'];
  pieceSet?: UserSettings['pieceSet'];
  autoQueen?: boolean;
  /** called for every legal user move (promotion chosen via built-in picker unless autoQueen) */
  onMove?: (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => void;
  /** premove set/cleared — parent shows nothing, board draws it; board itself fires onMove when it becomes legal */
  onPremoveChange?: (pm: { from: string; to: string } | null) => void;
  /** called when user taps a square (analysis uses it for nothing; optional) */
  onSquareClick?: (sq: string) => void;
}
export function Board(props: BoardProps): JSX.Element;
```
Behaviour: tap-to-move and drag-and-drop (pointer events, touch-action none on the board), legal dots/rings,
selected square, last move, check glow, coordinates, promotion picker overlay (4 pieces in a column over the
promotion file, iOS-like card), smooth move animation (diff old/new fen → slide moved pieces, fade captured),
premove (one premove; executed automatically when the position changes and it becomes legal; cancelled by
tapping elsewhere/right-click), arrows (SVG overlay per DESIGN.md geometry incl. knight L-arrows), marks,
classification badges with the 1.6 s animation, result badges, responsive square size (board fills width,
max 100vmin minus chrome), dark-mode friendly. Must be robust to rapid prop updates (online moves) and never
lose a premove/selection incorrectly. Also export `board/icons.tsx` (`ClassificationIcon`, `ResultIcon`
SVG components, usable in lists) and `board/pieces.ts` (`pieceUrl(set, 'wK')`).

**`web/src/engine/`** — Stockfish (owner: board+engine agent)
```ts
// web/src/engine/stockfish.ts
export interface EngineLine { multipv: number; depth: number; score: EvalScore /* side-to-move POV */; pv: string[] /* uci */ }
export class Engine {
  static shared(): Engine;                      // lazy singleton worker
  ready(): Promise<void>;
  /** search; resolves with best move + final lines; onInfo streams intermediate lines */
  analyse(fen: string, opts: { depth?: number; movetime?: number; multipv?: number; onInfo?: (lines: EngineLine[]) => void }): Promise<{ bestmove: string | null; lines: EngineLine[] }>;
  stop(): void;                                 // abort current search (the pending analyse resolves with what it has)
  setOption(name: string, value: string | number | boolean): void;
  newGame(): void;
}
// web/src/engine/bot.ts
export function botMove(level: number, fen: string, moveHistoryUci: string[]): Promise<string /* uci */>;
// bots per shared/BOTS: level 1-3 use Skill Level 0..5 with depth 1-4 + random/weak-move injection;
// 4-7 use UCI_LimitStrength + UCI_Elo (≥1320) or Skill Level + movetime; 8 = full strength, movetime 1000 ms.
// Add small "thinking" delays (400–1200 ms, random) so low bots don't move instantly.
// web/src/engine/analysis.ts
export interface AnalysisProgress { done: number; total: number }
export function analyseGame(moves: string[], opts: { depth: number; initialFen?: string; onProgress?: (p: AnalysisProgress, partial: Partial<StoredAnalysis>) => void; signal?: AbortSignal }): Promise<StoredAnalysis>;
export function winPercent(score: EvalScore /* white POV */): number;  // lichess formula
export function classifyMove(...): Classification;  // pure, unit-tested
// web/src/engine/openings.ts
export function lookupOpening(fen: string): { eco: string; name: string } | null; // uses web/src/data/openings.json (EPD keys)
export function openingForMoves(moves: string[]): { eco: string; name: string } | null; // deepest match
```
Classification rules (win% from white POV converted to mover's POV; `loss = winBefore(mover) − winAfter(mover)`):
* `book`: the position after the move is in the openings book and no earlier move of that side left book… (simply: in book, ply < 30).
* `forced`: the mover had exactly one legal move.
* `best`: played move == engine best (or its eval equals best within 0.5 % win).
* `excellent`: loss < 2 %; `good`: < 5 %; `inaccuracy`: < 10 %; `mistake`: < 20 %; `blunder`: ≥ 20 %
  (mate-related: allowing a forced mate from a non-losing position is at least a mistake; missing a mate-in-N
  that was available while still winning is at most `inaccuracy`/`best`-ish per loss).
* `miss`: opponent's previous move was a mistake/blunder (their loss ≥ 10 %) and this move fails to punish it
  (loss ≥ 10 % relative to the best reply) — overrides mistake/inaccuracy labels.
* `great`: played the best move, it was the *only* good move (second-best line ≥ 10 % worse for the mover, needs
  multipv 2) and the position after is not already totally winning before the move (mover win% before < 90 %).
* `brilliant`: a best/excellent move that sacrifices material (the moved piece can be captured with net
  material loss ≥ 2 pawns per static exchange or the move leaves a piece en prise with net loss, and it is not a
  simple recapture), the mover is not losing after it (win% ≥ 50 %), and was not already completely winning
  (win% before < 97 %). Pawn moves except promotions are never brilliant.
Accuracy per move (lichess): `acc = 103.1668 * exp(-0.04354 * (winBefore - winAfter)) - 3.1669` clamped 0..100
(mover POV, loss ≥ 0); game accuracy = mean of (harmonic mean, volatility-weighted mean) or just the mean of
harmonic and arithmetic means. Estimated rating from accuracy: simple monotone map (e.g. 40 % → 400 … 95 % → 2800).
Analysis runs at the given depth with multipv 2 on each position (positions with mate / game over handled
without engine). Must be cancellable and report progress.

**`web/src/` app shell, screens, api** (owner: app agent)
* `main.tsx`, `app.tsx` (router + tab bar), `styles/*.css` (tokens + iOS components), `ui/*` (reusable iOS components:
  List/Cell/Section, Button, SegmentedControl, Switch, Sheet, Alert, Avatar, NavBar, TabBar, Spinner, Toast, EmptyState),
  `i18n/{index.ts,uz.ts,ru.ts,en.ts}`, `telegram.ts` (WebApp SDK wrapper with graceful no-Telegram fallback:
  ready, expand, disableVerticalSwipes, setHeaderColor/BackgroundColor, BackButton, HapticFeedback, theme events,
  start_param, openTelegramLink, share via `https://t.me/share/url?url=&text=`, `switchInlineQuery`),
  `api/rest.ts`, `api/socket.ts` (reconnecting WS client with ping, typed events, offline banner),
  `state/*` (session/me, settings persisted to server + localStorage, live game store, clock interpolation
  using serverTime offset), `sound.ts` (WebAudio synth per DESIGN.md).
* Screens:
  1. **Home / O'ynash** (tab): large title "ShohmatBot", online counter, "Davom etayotgan o'yin" card if any,
     quick-pair grid of time-control presets (3 columns, iOS cards: "3+2 Blits"), rated/casual switch,
     big buttons "Do'stni taklif qilish" (create open challenge → share sheet) and "Bot bilan o'ynash",
     recent games list (3) with result icon.
  2. **Seek waiting sheet** with animated pawn, elapsed time, cancel.
  3. **Bot setup**: bot cards (avatar = piece glyph in a colored circle, name, Elo, one-line personality),
     color picker (white / random / black), time control (none or presets), toggles "Maslahat (hint)",
     "Orqaga qaytarish (takeback)".
  4. **Game** (online & bot): top player bar (avatar, name, rating, flag of connection, captured pieces +
     material diff), board, bottom player bar, clocks (iOS pill; turns red < 20 s with tick sound < 10 s,
     tenths below 10 s), horizontal SAN move strip (auto-scroll, tap to view earlier positions read-only),
     toolbar: resign (confirm alert), draw offer, abort (if allowed), flip, settings sheet, reactions (online),
     hint & takeback (bot). Incoming draw offer banner with accept/decline. Opponent disconnected banner with
     countdown → "G'alabani talab qilish" button. Game end sheet: big result icon (our badge), title
     ("G'alaba!", "Mag'lubiyat", "Durang"), reason, rating change ±N with new rating, buttons "Tahlil qilish",
     "Revansh" (online), "Yangi o'yin", "Ulashish". Bot games are uploaded via `POST /api/bot-games` when finished.
     Use `Engine`/`botMove` for bot games; bot games keep state locally (resume after reload from localStorage).
  5. **Analysis** (tab "Tahlil" shows: analyse last games list, paste PGN/FEN input, "Bo'sh doska" free analysis):
     eval bar (vertical, left of board, white/black fill, number label), board with best-move arrow and
     classification badge on the last move's destination (animated when stepping forward), eval graph
     (SVG area chart, tap/drag to jump, colored dots for mistakes/blunders/brilliants), summary card per
     player (accuracy %, estimated rating, counts per classification with icons — like a "Game Review" card),
     move list with icons, coach line ("Nf3 — eng yaxshi yurish", "Qh5?? — qo'pol xato. Eng yaxshisi: Nf3"),
     engine lines (top 2–3, depth, eval) toggle, nav controls (|< < > >|, autoplay), explore mode (moves on the
     board create a temporary variation with live engine eval; "Asosiy chiziqqa qaytish" button),
     depth selector (Tez 12 / Standart 16 / Chuqur 20), progress UI while analysing; results cached
     (`PUT /api/games/:id/analysis`, and localStorage for bot/PGN games). Share position/PGN copy.
  6. **Leaderboard / Reyting** (tab): segmented Bullet/Blitz/Rapid, segmented Global/Do'stlar/Hafta,
     rows (rank medal 🥇🥈🥉 for top 3, avatar, name, rating, value), sticky "my row" at the bottom.
  7. **Friends / Do'stlar** (tab): invite card (share link, inline switch), search users, friends list with
     online dot & "o'ynamoqda" state (tap → spectate), row actions: challenge (sheet with tc picker + rated),
     profile, remove. Incoming challenges section at the top (accept/decline).
  8. **Profile / Profil** (tab, also for other users): avatar, name, @username, ratings cards (3 categories
     with mini sparkline from history, best, W/L/D), bot record, games history (infinite list, filter online/bot),
     tap → analysis/replay. Own profile has a Settings entry: language, board theme (live preview mini board),
     piece set, sound, haptics, legal moves, coordinates, premoves, auto-queen, confirm resign, animation speed,
     about (version, credits/licenses link).
  9. **Challenge accept screen** (from deep link `c_<id>`): challenger card, tc, rated, "Qabul qilish"/"Rad etish".
* Global: incoming challenge toast/sheet anywhere; reconnect banner; when `hello.activeGameId` is set offer to
  return to the game; deep-link handling on startup.
* Dev login screen when not inside Telegram and `config.devAuth` is true (name field → `/api/auth/dev`).
  When neither Telegram nor dev auth is available, show a friendly "Open in Telegram" screen with the logo.

### Web tests
Vitest unit tests for `engine/analysis.ts` classification + accuracy, `engine/openings.ts`, clock interpolation.
Playwright e2e (`web/e2e/*.spec.ts`, config `web/playwright.config.ts`; use the pre-installed Chromium:
`launchOptions.executablePath: '/opt/pw-browsers/chromium'` if the bundled one is not found, or just default) against the real server
with `DEV_AUTH=1` serving the built web app: two browser contexts log in as two dev users, one creates a challenge,
the other accepts via `#/start/c_<id>`, they play a fool's mate, both see the end sheet and rating changes; a bot game
starts and the bot replies; analysis of a short game completes and shows classifications.

## Quality bar
* `npm run typecheck`, `npm test`, `npm run build` all pass from the repo root.
* No console errors in the browser during e2e.
* Mobile-first (iPhone 13 viewport 390×844 and small 360×640), works on desktop Telegram too.
* Accessible: buttons have labels, contrast OK in light & dark.
