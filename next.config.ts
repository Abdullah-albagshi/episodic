import type { NextConfig } from "next";
import { version } from "./package.json";

// Identifies this deploy. The app compares it with /api/version to offer "New version available".
const buildId =
  process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now());
// Shown at the bottom of You → Settings: package.json version, the deployed commit and the build day.
const commit = (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7);

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
    NEXT_PUBLIC_APP_VERSION: version,
    NEXT_PUBLIC_APP_COMMIT: commit,
    NEXT_PUBLIC_BUILT_AT: new Date().toISOString(),
    // The Vercel project still has the key under its Expo-era name.
    NEXT_PUBLIC_TMDB_API_KEY:
      process.env.NEXT_PUBLIC_TMDB_API_KEY || process.env.EXPO_PUBLIC_TMDB_API_KEY || "",
  },
  // Let phones on the home Wi-Fi open the dev server (http://192.168.x.x:3000).
  allowedDevOrigins: ["192.168.*.*"],
  cacheComponents: true,
  partialPrefetching: true,
  images: { unoptimized: true },
  // Links saved from the old Expo app used /show/123 and /movie/123.
  async redirects() {
    return [
      { source: "/show/:id(\\d+)", destination: "/show?id=:id", permanent: true },
      { source: "/movie/:id(\\d+)", destination: "/movie?id=:id", permanent: true },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
