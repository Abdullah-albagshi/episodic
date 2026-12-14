# Episodic

A personal, local-first **TV tracker** built to replace [TV Time](https://www.tvtime.com), which shuts down on **July 15, 2026**. Track the shows you watch, mark episodes, see what's up next and what's airing soon, and **import your TV Time history** before it's deleted.

Runs on **iOS, Android, and the web** from one codebase.

## Highlights

- **Local-first** — your watch data lives on your device (SQLite on mobile, `localStorage` on web). No account, no server.
- **Up next** — the next unwatched episode for every show you're watching.
- **Library** — everything you track, filterable by Watching / Plan to watch / Completed / Dropped.
- **Show detail** — seasons and episodes; tap to mark watched, or mark a whole season at once.
- **Search** — find shows via [TMDB](https://www.themoviedb.org) and add them to your library.
- **Upcoming** — episodes with future air dates for the shows you follow.
- **Import from TV Time** — dry-run preview, parallel import with cancel, and manual TMDB rematch for unmatched titles.
- **Backup & restore** — export your whole library to JSON so you're never locked in again.
- **Installable everywhere, free** — installable offline web app for iPhone and Android, plus an Android APK built by GitHub Actions or EAS.

## Tech stack

- [Expo](https://expo.dev) (React Native) + [Expo Router](https://docs.expo.dev/router/introduction/) + TypeScript
- [NativeWind v4](https://www.nativewind.dev) (Tailwind CSS) for styling — dark media-tracker theme in `tailwind.config.js`
- [TanStack Query](https://tanstack.com/query) for all async DB/TMDB state — caching, background refetch, and automatic invalidation after mutations (`lib/queries.ts`)
- [Zustand](https://zustand.docs.pmnd.rs) for global client state — TMDB key and library filter (`lib/store.ts`)
- `expo-sqlite` on native, `localStorage` on web (unified behind `lib/db.ts`)
- [TMDB API](https://developer.themoviedb.org/docs) for show/episode metadata

### State management

- **Server/DB state → React Query.** Every read (`useShows`, `useEpisodes`, `useContinueWatching`, `useUpcoming`, TMDB search/detail) is a query; every write (`useAddShow`, `useToggleEpisode`, `useSetShowStatus`, `useImportTvTime`, …) is a mutation that invalidates the affected queries, so screens update automatically without manual refetch-on-focus.
- **Client state → Zustand.** The `useAppStore` holds the TMDB API key (hydrated from storage at launch, read by the TMDB client via `getApiKey()`) and the current library filter.

## Prerequisites

- Node.js 18+ and npm
- A free **TMDB API key** — create one at [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api). Either a v3 API key or a v4 read access token works. You paste it into the app's Settings (stored only on your device).

## Getting started

```bash
npm install
npm run web      # open in the browser
# or
npm start        # Expo dev server: press a (Android), i (iOS), or scan with Expo Go
```

On first launch, go to **Settings → TMDB API key**, paste your key, and save. Then use **Search** to add shows.

## Importing from TV Time

TV Time deletes all personal data after **July 15, 2026** — export yours now, even before you finish setting this up.

1. In TV Time, request your data export via their GDPR self-service download.
2. In Episodic: **Profile / Settings → Import from TV Time → Select GDPR ZIP or CSVs** (the ZIP is preferred; no need to unzip).
3. Review the **dry-run preview** (nothing is written yet).
4. Tap **Import for real**. Matching runs in parallel; you can **Cancel** mid-import (already-imported items are kept).
5. For any **Shows/Movies not found**, tap **Rematch**, search TMDB, and pick the correct title — watched history from the export is applied automatically.

## Install on your phone (free)

One codebase, three ways to install. None of them cost anything.

### 1. Installable web app (iPhone and Android)

The web build is an installable web app (PWA): it has a home-screen icon, opens full screen, and works offline once loaded.

```bash
npm run export:web   # static site in dist/
npm run serve:web    # preview dist/ locally
```

Host `dist/` on any static host over HTTPS. The host needs one rule: **serve `index.html` for any path that isn't a file** (single-page app fallback), so deep links like `/show/123` work. Don't cache `sw.js` and `index.html` for long (`Cache-Control: no-cache`); everything under `/_expo/static/` is content-hashed and can be cached forever.

Then on the phone:

- **iPhone (Safari):** Share → **Add to Home Screen**.
- **Android (Chrome):** menu → **Install app**, or use **You → Settings → Install app**.

How it works: `public/index.html` (HTML template with the iOS meta tags), `public/manifest.webmanifest` (name, colors, icons), and `public/sw.js` (service worker: network-first for the page, cache-first for hashed bundles, TMDB requests untouched). The worker is not registered on `localhost`, so `npm run web` never serves stale code. Data stays in the browser's `localStorage`; the app asks the browser to keep it persistent, and an installed home-screen app is not subject to Safari's 7-day cleanup. Use **Export backup** to move data between the browser and the native app.

### 2. Android APK

**Easiest, no accounts:** every push to `main` (and every PR touching app code) runs the **Android APK** GitHub Actions workflow (`.github/workflows/android-apk.yml`). Open the run on GitHub, download the APK from **Artifacts**, and open it on your phone (allow "install unknown apps" once). You can also start it by hand from the Actions tab → Android APK → Run workflow.

**With EAS (Expo's free build service):**

```bash
npm i -g eas-cli
eas login         # free Expo account
eas init          # one time: writes the projectId into app.json — commit it
npm run build:android   # "preview" profile → APK download link
```

**On your own computer** (needs Android Studio / Android SDK and JDK 17):

```bash
npm run android:apk:local
# → android/app/build/outputs/apk/release/app-release.apk
```

The GitHub and local builds are signed with Expo's template debug key. That's fine for your own phones and lets each new APK install over the old one. Google Play needs a proper upload key: use `npm run build:android:prod` (EAS manages the key) and a one-time $25 Play Console account.

`android/` and `ios/` are generated from `app.json` by `expo prebuild` and are not committed. App icon, adaptive icon and splash live in `assets/`.

### 3. iPhone native app (later, paid)

The same code builds for iOS. When you have an Apple Developer account ($99/year): `npm run build:ios` (ad-hoc) or `npm run build:ios:prod` (App Store, then review). Bump `expo.version`, `android.versionCode` and `ios.buildNumber` in `app.json` before each store release.

## Accounts and cloud sync (optional, free)

Sign-in and sync use [Supabase](https://supabase.com) (free plan: 500 MB database, 50,000 users). The app stays **offline-first**: your phone or browser keeps the full library, every change is queued locally, and it syncs when you're online and signed in. Without Supabase settings the app runs local-only, exactly as before.

**One-time setup**

1. Create a free project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. In **SQL Editor**, run [`supabase/migrations/20261214000000_sync.sql`](supabase/migrations/20261214000000_sync.sql). It creates the `shows`, `episodes` and `settings` tables, locked to each user with row-level security.
3. In **Project Settings → API**, copy the project URL and the anon (publishable) key. Put them in [`.env.production`](.env.production), which is committed and used by every release build (Vercel, the APK workflow, EAS). Both values are public by design. For a different project locally, use `.env.local` (see [`.env.example`](.env.example)). Never commit the service_role / secret key.
4. In **Authentication → URL Configuration**, set the Site URL to your web app's address and add `episodic://auth-callback` to the redirect URLs.
5. Optional, Google sign-in: create an OAuth client in Google Cloud and enable the Google provider under **Authentication → Sign In / Providers**. Email and password sign-in works without this step.

**How sync behaves**

- Sign in under **You → Settings → Account & sync**. The first time an account is used on a device, local and cloud data are merged: anything only on the device is uploaded, anything only in the cloud is downloaded, and an episode watched on either side stays watched. Your TV Time import and existing library carry over this way.
- After that, changes sync a couple of seconds after you make them, when the app comes back to the foreground, and every 5 minutes. The last device to sync a change wins.
- Signing out keeps the library on the device. **Clear all data** while signed in also clears the cloud copy.
- The TMDB key is synced as a setting, so you only enter it once per account.
- A free Supabase project pauses after a week without any requests. The app keeps working offline, and you can restore the project from the dashboard.

## Shared TMDB key (optional)

Set `EXPO_PUBLIC_TMDB_API_KEY` at build time to give everyone a working TMDB key: in Vercel under **Settings → Environment Variables** (then redeploy), and as the `TMDB_API_KEY` repository secret for the APK workflow. A key a user saves under **You → Settings** overrides it, and leaving that field empty falls back to the shared key. The key ends up inside the app bundle, which is normal for TMDB's read-only keys.

## Deploy the web app (Vercel, free)

The web build is static files, hosted on [Vercel](https://vercel.com)'s free Hobby plan. [`vercel.json`](vercel.json) holds the build command (`npm run export:web`, which runs `expo export -p web` and then moves the icon fonts out of an `assets/node_modules` folder that Vercel skips on upload), the output folder (`dist`), the fallback of unknown paths to `index.html`, and cache headers: `index.html` and the service worker are never cached, so each deploy shows up on the next launch, and hashed bundles are cached for a year.

- **From GitHub (recommended):** in Vercel, **Add New → Project**, import this repo, and deploy. No settings or environment variables are needed; the Supabase settings come from `.env.production`. Every push to `main` deploys, and pull requests get preview URLs.
- After the first deploy, set the `*.vercel.app` address (or your own domain) as the Site URL in Supabase, and add `https://<address>/**` to its redirect URLs.

## Project structure

```
app/
  _layout.tsx          # Root stack, DB init, global.css
  (tabs)/
    index.tsx          # Home / Up next
    library.tsx        # My shows (filterable grid)
    search.tsx         # TMDB search + add
    upcoming.tsx       # Future episodes
    settings.tsx       # TMDB key, backup/restore, import
  show/[id].tsx        # Show detail + episode tracking
  import.tsx           # TV Time CSV import flow
components/
  ui.tsx               # Poster, Button, ProgressBar, EmptyState, etc.
lib/
  db.ts                # Storage layer (SQLite / web) + high-level queries
  queries.ts           # React Query client + query/mutation hooks
  store.ts             # Zustand store (API key, library filter)
  supabase.ts          # Supabase client (null when not configured)
  auth.ts              # Email/password and Google sign-in
  sync.ts              # Offline-first sync: outbox, push, pull, first-login merge
  tmdb.ts              # TMDB client
  export.ts            # JSON backup / restore
  import/tvtime.ts     # TV Time CSV parser + import
  types.ts             # Shared types
public/                # Web app shell: index.html, manifest, service worker, icons
supabase/migrations/   # Cloud database schema + row-level security
assets/                # App icon, Android adaptive icon, splash
global.css             # Tailwind entry (NativeWind)
tailwind.config.js     # Theme
```

## Data & privacy

Your library lives on your device. If you sign in, it is also stored in your own Supabase project, where row-level security means each account can only read its own rows. Other network calls go to TMDB (for search, posters, and episode lists) using the API key you provide. Use **Settings → Export backup** to keep a portable copy of your data.

## Roadmap (not in v1)

Realtime sync, ratings/notes, home-screen widgets, new-episode notifications, and Trakt/TVmaze import.
