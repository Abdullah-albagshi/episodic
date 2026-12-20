# Episodic

A personal, local-first **TV and movie tracker** built to replace [TV Time](https://www.tvtime.com), which shuts down on **July 15, 2026**. Track the shows and movies you watch, mark episodes, see what's up next and what's airing soon, and **import your TV Time history** before it's deleted.

Episodic is an installable web app (PWA) made for the iPhone home screen. It also works in any modern browser on Android and desktop.

## Highlights

- **Local-first**: your library lives in the browser and works offline. Accounts and cloud sync are optional.
- **Up next**: the next unwatched episode for every show you're watching, with one-tap mark watched and Undo.
- **Upcoming**: new and future episodes for the shows you follow. New episodes from the last week show as a badge on the tab and on the home-screen icon.
- **Library**: shows and movies, filterable by status, with a quick "find in library" search.
- **Show and movie detail**: collapsible hero, seasons and episodes, mark a whole season, status sheet.
- **Search**: find shows and movies via [TMDB](https://www.themoviedb.org) and add them.
- **You**: stats, watch history, account and settings.
- **Import from TV Time**: dry-run preview, parallel import with cancel, and manual TMDB rematch for unmatched titles.
- **Backup and restore**: export the whole library to JSON.
- **Themes**: six built-in themes (four dark, two light), Auto to follow the phone, and your own themes with a colour editor that checks readability.
- **English and Arabic**, with right-to-left layout.

## Tech stack

Matches the [Our Home](https://github.com/Abdullah-albagshi/Our-Home) app:

- [Next.js 16](https://nextjs.org) App Router (Cache Components, Turbopack), React 19, TypeScript
- [Tailwind CSS 4](https://tailwindcss.com) with [shadcn/ui](https://ui.shadcn.com) (Radix UI) and [lucide](https://lucide.dev) icons, [sonner](https://sonner.emilkowal.ski) toasts
- [TanStack Query](https://tanstack.com/query) for all data reads and writes (`src/lib/queries.ts`)
- [Zustand](https://zustand.docs.pmnd.rs) for client state (`src/lib/store.ts`)
- [Supabase](https://supabase.com) for accounts and offline-first sync
- [i18next](https://www.i18next.com) for English and Arabic
- [Vitest](https://vitest.dev) and ESLint

### Built for the iPhone home screen

- Hand-written service worker (`public/sw.js`): pages and hashed assets are cached, so the app opens offline.
- Web app manifest (`src/app/manifest.ts`), Apple splash screens for every iPhone size (`public/splash`, made by `scripts/make-splash.py`), black-translucent status bar, safe-area padding.
- "New version available" banner: the app compares its build id with `/api/version` and offers a reload.
- App icon badge (Badging API) for new episodes.
- Inputs are 16px so Safari doesn't zoom, taps have no 300 ms delay, and haptics use `navigator.vibrate` where supported.
- Every page is static. Show and movie pages use `/show?id=` and `/movie?id=`, so they work offline from the cache.

## Prerequisites

- Node.js 20.9+ and npm
- A free **TMDB API key** from [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) (v3 key or v4 read access token), unless the deploy provides a shared key.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000 (phones on the same Wi-Fi can open http://<your-ip>:3000)
```

Other scripts: `npm run build`, `npm start`, `npm run lint`, `npm run typecheck`, `npm test`.

The service worker only registers in production builds, so `npm run dev` never serves stale code.

## Install on your phone

Open the site in Safari, tap **Share → Add to Home Screen**. On Android, use Chrome's **Install app**. The library is stored in the browser; the app asks for persistent storage, and an installed home-screen app isn't subject to Safari's 7-day cleanup. Sign in or use **Export backup** to move data between devices.

## Importing from TV Time

1. In TV Time, request your data export via their GDPR self-service download.
2. In Episodic: **You → Settings → Import from TV Time → Select GDPR ZIP or CSVs** (the ZIP is preferred; no need to unzip).
3. Review the **dry-run preview** (nothing is written yet).
4. Tap **Import for real**. Matching runs in parallel; you can **Cancel** mid-import (already-imported items are kept).
5. For any **Shows/Movies not found**, tap **Rematch**, search TMDB, and pick the correct title.

## Accounts and cloud sync (optional, free)

Sign-in and sync use Supabase. The app stays **offline-first**: the browser keeps the full library, every change is queued locally, and it syncs when you're online and signed in. Without Supabase settings the app runs local-only.

**One-time setup**

1. Create a free project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. In **SQL Editor**, run [`supabase/migrations/20261214000000_sync.sql`](supabase/migrations/20261214000000_sync.sql).
3. In **Project Settings → API**, copy the project URL and the anon (publishable) key into [`.env.production`](.env.production) as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Both values are public by design. For a different project locally, use `.env.local` (see [`.env.example`](.env.example)). Never commit the service_role / secret key.
4. In **Authentication → URL Configuration**, set the Site URL to the web app's address and add `https://<address>/**` to the redirect URLs.

**How sync behaves**

- The first time an account is used on a device, local and cloud data are merged, and an episode watched on either side stays watched.
- After that, changes sync a couple of seconds after you make them, when the app comes back to the foreground or online, and every 5 minutes. The last device to sync a change wins.
- Signing out keeps the library on the device. **Clear all data** while signed in also clears the cloud copy.
- A free Supabase project pauses after a week without requests. The app keeps working offline.

## Shared TMDB key (optional)

Set `NEXT_PUBLIC_TMDB_API_KEY` at build time (in Vercel under **Settings → Environment Variables**, then redeploy) to give everyone a working key. The older name `EXPO_PUBLIC_TMDB_API_KEY` is still read as a fallback. A key saved under **You → Settings** overrides it.

## Deploy (Vercel, free)

[`vercel.json`](vercel.json) sets the framework to Next.js and keeps `sw.js` uncached so each deploy reaches phones on the next launch. Import the repo in Vercel and deploy; every push to `main` deploys and pull requests get preview URLs. No environment variables are required; the Supabase settings come from `.env.production`.

## Project structure

```
src/
  app/                 # Routes: / (home), upcoming, search, library, you, show, movie, import
    layout.tsx         # Fonts, Apple web app meta, splash screens, boot script
    manifest.ts        # Web app manifest
    api/version/       # Build id for the update banner
  components/          # AppShell (tab bar), sheets, dialogs, states, media, detail screens
    ui/                # shadcn/ui primitives
  lib/
    db.ts              # Local store (localStorage, held in memory) + queries
    queries.ts         # TanStack Query hooks
    store.ts           # Zustand store
    sync.ts            # Offline-first Supabase sync: outbox, push, pull, first-login merge
    tmdb.ts            # TMDB client
    import/tvtime.ts   # TV Time import
    i18n/              # English and Arabic strings
public/
  sw.js                # Service worker
  splash/ icons/       # Apple splash screens and app icons
supabase/migrations/   # Cloud database schema + row-level security
```

## Data and privacy

Your library lives in your browser. If you sign in, it is also stored in your Supabase project, where row-level security means each account can only read its own rows. Other network calls go to TMDB for search, posters and episode lists.
