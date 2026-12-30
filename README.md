# Family Tycoon — Async Family Monopoly (London Edition)

A mobile-first, chat-native, PWA-ready web app for playing **asynchronous, multi-day UK London Monopoly (£)** with a private family group. Built around a pluggable `GameRulesAdapter` architecture so additional family board games can share the same room, chat, turn, and event-log engine.

## Features
- **Chat-First Tabletop Stream:** Dice rolls, London Title Deeds, Auto-Rent receipts, Chance/Community Chest cards, Monopoly quick-build prompts, emoji reactions, and inline Accept/Counter/Decline Trade cards live chronologically alongside family banter.
- **One-Tap London Board Map:** View all 40 London streets, houses, hotels, Jail status, and Free Parking pot anytime in a clean slide-over map drawer.
- **Live Multi-Device Sync (Vercel Functions + Private Blob / Upstash Redis):** Create a room with a 4-character join code (or open the pre-seeded `LNDN` demo game), share the `?room=CODE` invite link, and play seamlessly across phones.
- **Configurable House Rules:** Free Parking Jackpot, Double GO (£400), Async Sealed Auctions, Even Building Rule, and Turn Timer windows (`12h` / `24h` / `48h` / `None`).

## Scripts
```bash
npm install
npm run dev      # Start Vite dev server
npm test         # Run Vitest Monopoly engine test suite
npm run build    # Type-check & build production bundle
npm run lint     # Run oxlint
```
