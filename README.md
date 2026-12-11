# Bestie Bash

Play turn-by-turn multiplayer board games with friends **without an internet connection or backend server**. Bestie Bash synchronizes game state, offline chat, emoji reactions, match results, rematches, and friendly prize vouchers using compact text packets exchanged via **Copy/Paste, SMS, Web Share, or QR codes**.

---

## Key Features

### Games Included
- **Tic-Tac-Toe** (`3×3`, 2 players) — Classic X vs. O with win/loss/draw detection.
- **Carrom** (2-player Singles or 4-player Doubles) — Interactive physics-based striker & coin mechanics, Queen cover rules, foul penalties, and multi-board match scoring up to 25 points.
- **Ludo** (2–4 players) — Dice rolls, yard exit rules, captures, safe squares, exact-roll finishes, and rankings.

### Zero-Server Offline Sync
- **Compact Packet Protocol**: Every action (room host/join, roster, rules, start, moves, chat, reactions, vouchers, rematch) encodes into deterministic, checksummed text packets (`src/packet.ts`).
- **One-Tap Sharing & Scanning**: Send packet bundles via native Share sheet, Clipboard Copy, SMS (`sms:` deep link), or QR code (`qrcode` + `jsqr` camera scanner).
- **Ordered Outbox & Gap Detection**: Automatically orders outgoing packets (room/moves before chat/reactions), tracks delivery acknowledgments, and warns if an incoming packet arrives out of sequence.
- **Paste-Anything Inbox**: Paste casual messages containing embedded packets directly inside a room or from the home inbox.

### Active In-Game Experience
- **Layered Tabletop Themes**: Procedural backdrops and lighting for Dark and Light modes (*Chalkboard Studio* for Tic-Tac-Toe, *Warm Wood Parlor* for Carrom, *Tabletop Felt Lounge* for Ludo, and *Classic Slate Matrix* when themes are disabled).
- **Header Controls & Focus Mode**: Mute/unmute synthesized sound effects, toggle **Focus Mode** to hide the side dock and center the board, or open the **Invite** QR/link modal.
- **Turn Spotlight & Quick Sync**: Highlights the active player's turn card and renders a one-tap **Quick Sync** bar right below the board whenever packets are waiting to be sent.
- **Tabbed Workspace Dock (`Chat` | `Sync` | `Info`)**:
  - **Chat**: Offline roster chat with quick replies (`GG`, `Your turn`, `Rematch?`), delivery status, and unread message badges.
  - **Sync**: Receive packets (paste or QR scan) and manage the Send Outbox (`Resend`, `Mark failed`).
  - **Info**: Read-only active `GameRulesCard`, private room privacy notice, and chronological Move History.

### Match Results, Rematches & Prize Vouchers
- **Match Result Announcements**: Distinct Win, Loss, and Draw/Tie cards (`MatchResultCard`) with confetti celebrations, final scores/rankings, and direct **Rematch** or **Back to Games** actions.
- **Mutual Rematch Flow**: Proposes a new room with swapped starting turns while keeping players and room configuration intact.
- **Friendly Prize Vouchers**: Players configure custom or suggested prizes (including KitKat treats, Jewellery gifts, Car toys, Bubble tea, Movie night, etc.) with custom vector/emoji badges. Winners reveal/claim scratch-style vouchers stored in their local **Voucher Wallet**, with support for redeem, extend, and swap requests over packets.

### Privacy-First Local Profiles & Photos
- **Local Profile Photos**: Upload from gallery or capture via camera, crop in a square-to-circle modal, and resize/compress locally to `128×128` (`src/photo.ts`, 5 MB upload limit).
- **On-Device Only**: Photos are stored strictly in browser storage and **never** transmitted in packets. Players can also assign local photos to friends per room (`FriendPhotoModal`).
- **Offline Backup Export**: Includes local profile data and photos.

### Locked Rules & Developer Mode
- **Fixed Rules (`src/config.ts`)**: `RULES_CONFIG` and `VERSION` lock default game rules, series format, and voucher settings for all normal users. Incoming start/rules packets that do not match `RULES_CONFIG` are rejected with `"Ignored: rules don't match this app version."`.
- **Developer Access**: Tapping the app version in **Settings** 7 times opens **Developer access**, verified via Web Crypto SHA-256 (`"bestie-bash-v1:" + code === DEVELOPER_CODE_HASH`) with a 5-second lockout after 3 failed attempts. Unlocks a `Dev` badge and **Developer** tab with rule overrides, local room management, packet log, seed/checksum debug tools, and logout.

### Progressive Web App (PWA)
- Configured with `vite-plugin-pwa` for installability, standalone display, and offline asset caching (`dev-dist` / `dist`).

---

## Tech Stack

- **Framework**: React 19 + TypeScript
- **Build Tool**: Vite 8 + `vite-plugin-pwa`
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`)
- **Icons & Motion**: `lucide-react`, `motion`
- **QR Generation & Scanning**: `qrcode`, `jsqr`
- **Audio**: Web Audio API procedural sound effects (`src/sound.ts`)

---

## Getting Started

### Prerequisites
- Node.js 18+ (or Bun)

### Installation & Development
```bash
npm install
npm run dev
