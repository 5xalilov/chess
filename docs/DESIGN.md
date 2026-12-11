# ShohmatBot — design system

Two sources are merged here:

1. **Board design system** — measured tokens from the user's `shaxmat_doska` package (colors, highlight
   opacities, arrow geometry, badge placement, animation timing). We use these *numbers*.
   We do **not** ship that package's piece PNGs, icon SVGs or videos: they are third-party artwork.
   Pieces come from open-licensed sets (`web/public/pieces/*`, see `docs/CREDITS.md`), and the
   move-classification icons, result badges and animations are drawn by us (SVG + CSS).
2. **iOS (Human Interface Guidelines) look** — clear, airy, system font, grouped lists, large titles,
   translucent bars, spring-y but short motion. Lichess-like restraint: no ads, no clutter.

## 1. App UI (iOS)

| Token | Light | Dark |
|---|---|---|
| `--bg` (grouped background) | `#F2F2F7` | `#000000` |
| `--bg-elevated` (cells, cards) | `#FFFFFF` | `#1C1C1E` |
| `--bg-elevated-2` | `#F2F2F7` | `#2C2C2E` |
| `--label` | `#000000` | `#FFFFFF` |
| `--label-2` (secondary, 60%) | `rgba(60,60,67,.6)` | `rgba(235,235,245,.6)` |
| `--label-3` (tertiary, 30%) | `rgba(60,60,67,.3)` | `rgba(235,235,245,.3)` |
| `--separator` | `rgba(60,60,67,.29)` | `rgba(84,84,88,.6)` |
| `--fill` (controls) | `rgba(120,120,128,.12)` | `rgba(120,120,128,.24)` |
| `--accent` (brand green) | `#4C8A2E` | `#7DBE4F` |
| `--accent-tint` | `rgba(76,138,46,.12)` | `rgba(125,190,79,.18)` |
| `--red` | `#FF3B30` | `#FF453A` |
| `--orange` | `#FF9500` | `#FF9F0A` |
| `--yellow` | `#FFCC00` | `#FFD60A` |
| `--blue` | `#007AFF` | `#0A84FF` |
| `--gold` (winner) | `#DBAC16` | `#DBAC16` |

* Follow Telegram's `colorScheme` (light/dark) and update live on `themeChanged`.
  Set Telegram header/background colors to `--bg`.
* Font: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.
  Clocks use `font-variant-numeric: tabular-nums`, weight 600.
* Type scale (px / weight): Large Title 34/700, Title1 28/700, Title2 22/700, Title3 20/600, Headline 17/600,
  Body 17/400, Callout 16/400, Subhead 15/400, Footnote 13/400, Caption 12/400.
* Spacing grid 4 px. Screen side padding 16 px. Grouped-list inset cells: radius 12 px, height ≥ 44 px,
  inset separators (start after icon). Cards radius 16 px. Buttons: filled (accent) radius 12 px height 50 px,
  tinted (accent-tint background, accent label), plain. Minimum touch target 44×44.
* Tab bar: 5 tabs, translucent (`backdrop-filter: saturate(180%) blur(20px)`, background `--bg-elevated` at 80%),
  hairline top border, SF-Symbols-style line icons (we draw them as inline SVG, 2 px stroke, 26 px),
  active tint `--accent`, label 10/500. Respect `env(safe-area-inset-bottom)` and Telegram
  `contentSafeAreaInset` / `safeAreaInset`.
* Navigation: large-title screens on tabs; pushed screens get a compact centered title; use Telegram
  `BackButton` when available, plus an in-app back chevron when not inside Telegram.
* Sheets: bottom sheets with grabber, radius 14 px top, dimmed backdrop `rgba(0,0,0,.4)`, slide up 280 ms
  `cubic-bezier(.32,.72,0,1)`. Action sheets / alerts in iOS style (centered alert 270 px wide, radius 14).
* Segmented control: iOS style (fill track, white/elevated thumb with shadow, 32 px tall, 8 px radius).
* Switches: iOS 51×31, green `#34C759` on.
* Motion: 180–300 ms, `cubic-bezier(.32,.72,0,1)` for sheets, `ease-in-out` for pieces. Honour
  `prefers-reduced-motion`.
* Haptics (Telegram `HapticFeedback`): `selectionChanged` on piece pick-up, `impactOccurred('light')` on move,
  `('medium')` on capture, `notificationOccurred('warning')` on check / low time, `('success'|'error')` on game end.
* Empty states: centered SF-style glyph, Title3 text, Subhead secondary explanation, one tinted button.

## 2. Board (from the measured board design system)

### Board themes
| Theme | Light square | Dark square |
|---|---|---|
| green (default, from the package) | `#EBECD0` | `#739552` |
| brown | `#F0D9B5` | `#B58863` |
| blue | `#DEE3E6` | `#8CA2AD` |
| gray | `#E0E0E0` | `#A0A0A0` |
| purple | `#EAE4F2` | `#9C88B8` |

Board corner radius 6 px (only outer corners), no frame in app (the package frame `#302E2B` is used for the
eval bar background in dark mode).

### Coordinates
Inside the board: rank numbers top-left of the a/h file squares, file letters bottom-right of the first rank
squares. Font 600 weight, ~11.5 % of square size; color = the *opposite* square color (light text on dark squares,
dark text on light squares).

### Square states (overlay on the square, below the piece)
| State | Color | Opacity |
|---|---|---|
| Last move (from + to) | `#FFFF33` | 50 % (≈ `#F5F581` on light, `#B9CA42` on dark) |
| Selected piece square | `#FFFF33` | 50 % |
| Mark (right-click / pencil) default | `#EB6150` red | 80 % |
| Mark + Shift | `#ACCE59` green | 80 % |
| Mark + Ctrl | `#FFAA00` yellow | 80 % |
| Mark + Alt | `#52B0DC` blue | 80 % |
| Premove squares | `#F42A32` | 50 % |
| Check (king square) | radial gradient `#FF0000` → transparent | — |
| Legal move dot | black | 14 %, diameter 32.8 % of square, centered |
| Legal capture ring | black | 14 %, ring thickness 5.56 % of square, outer = square inscribed circle |
| Hover target while dragging | white inner border | 65 %, 5 % of square |

### Arrows
Colors `rgb(255,170,0)` yellow, `rgb(159,207,63)` green, `rgb(248,85,63)` red, `rgb(72,193,249)` blue,
opacity 0.64 (0.8 × 0.8). Engine best-move arrow uses green; threat arrow red.
Geometry in a 100-unit board (square = 12.5): shaft width 2.75; head width 6.5, head length 4.5;
the arrow starts 4.5 units from the origin square's center and the tip ends at the destination center.
Knight moves are drawn as an "L": long leg first, then the short leg.
Reference polygon code: see `strelka_nuqtalari()` in the package (`doska.py`) — reproduced in
`web/src/board/arrows.ts`.

### Move-classification badges
Badge = colored circle with a white glyph and a soft drop shadow (`0 1px 0 rgba(0,0,0,.3)` style offset shadow
slightly below the circle). Size 40 % of the square; center at (94 %, 6 %) of the square (top-right corner,
overhanging). On the rightmost file shift left by 16 % of a square, on the top rank shift down by 16 %.

| Kind | Color | Glyph (ours) |
|---|---|---|
| brilliant | `#26C2A3` | `!!` |
| great | `#749BBF` | `!` |
| best | `#81B64C` | ★ (5-point star) |
| excellent | `#81B64C` | 👍-like thumbs up (line drawing) |
| good | `#95B776` | ✓ check |
| book | `#D5A47D` | open book |
| forced | `#96AF8B` | → arrow |
| inaccuracy | `#F7C631` | `?!` |
| mistake | `#FFA459` | `?` |
| miss | `#FF7769` | ✕ |
| blunder | `#FA412D` | `??` |
| winner | `#DBAC16` | crown |
| checkmate_* | `#EC6250` / dark `#312E2B` | `#` |
| resign_* | white `#FFFFFF` w/ dark glyph / black `#312E2B` | flag |
| timeout_* | as resign | clock |
| draw_* | `#9E9E9E` white / `#312E2B` black | `½` |

### Classification animation (1.6 s total; ours, in CSS)
1. 0–300 ms: the square fills with the badge color at 80 %; a big glyph (≈ 60 % of square) scales 0.4 → 1
   in the square center; a pill label ("Ajoyib!!", "Qo'pol xato??" …) pops above the square.
2. 300–1000 ms: hold.
3. 1000–1300 ms: square fill fades out, the glyph shrinks & moves to the top-right badge position while its colored
   circle background fades in; the pill shrinks and fades.
4. after 1300 ms: only the corner badge remains.
Played only for brilliant, great, best, inaccuracy, mistake, blunder (and results: winner/draw/checkmate/resign/
timeout on kings when a game ends). Other classifications just show the static badge.

### Piece movement
Moves animate 180 ms `ease-in-out` (setting `animation: normal`), 90 ms (`fast`), 0 (`none`).
Dragged piece is scaled 1.15× and lifted above the finger on touch devices (offset −0.6 square on Y) so the
finger does not hide it. No effect for check besides the red king glow.

## 3. Sounds
Synthesised with WebAudio (no audio files): move (short wooden "tock" ~ 90 ms), capture (two-layer, brighter),
check (higher pitched), castle (two quick tocks), promote, game start (soft two-note chime), game end (three-note),
low time (tick), illegal (dull). Volume modest. Respect the `sound` setting.
