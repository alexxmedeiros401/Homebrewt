# Homebrewt.com — The #1 AI-First Video Game Development Forum

A full-stack, BlackHatWorld / XenForo-inspired power forum built specifically for **AI-first video game developers** (not Reddit). Backed by Express 5, Node 24's built-in SQLite (`node:sqlite`), React 19, TypeScript, and Tailwind CSS v4.

## Quick Start

```bash
# Install dependencies
npm install

# Run API + Vite dev server (http://localhost:5173)
npm run dev

# Or build & serve production single-port bundle (http://localhost:3001)
npm run build
npm start

# Reset and re-seed demo database anytime
npm run seed:reset
```

The forum starts empty. Only the explicit local demo reset above adds sample posts and demo accounts.

## Instant Demo Accounts (Password: `Password123!`)
- **Admin:** `FounderAlex` (`admin@homebrewt.com`) — Full Admin Control Panel (`/admin`), Marketplace Launch Gate, User Promotion & Mod Queue
- **Moderator:** `ShaderWarden` (`mod@homebrewt.com`) — Thread Pin/Lock/Move/Prefix & Reports Queue
- **Executive VIP:** `NeuralForge` (`exec@homebrewt.com`) — VIP Lounge, Signatures, ±3 Rep Power
- **Jr. VIP:** `VoxelAlchemist` (`jrvip@homebrewt.com`) — Jr. VIP Lounge, 100MB Uploads, Thread Bump, ±2 Rep Power
- **Newbie:** `FreshBrewer` (`newbie@homebrewt.com`) — Experience restricted VIP gates & rank progression

## Marketplace Status (Built, Not Live Yet)
By default, `marketplace_live` is **`false`**. Regular users see the **Pre-Launch Vault** with staged categories, BHW-style seller qualification requirements, and a working Founding Seller Waitlist. Staff (`FounderAlex` / `ShaderWarden`) can click **Admin Preview Built Marketplace** on `/marketplace` or toggle the **Marketplace Launch Gate** inside `/admin`.
