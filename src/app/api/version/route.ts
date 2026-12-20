/**
 * The build this deploy was made from. Open copies of the app poll it and offer to
 * reload when it no longer matches the build they are running.
 *
 *   GET /api/version → { "build": "dpl_…" }
 */
export function GET() {
  return Response.json(
    { build: process.env.NEXT_PUBLIC_BUILD_ID ?? "" },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
