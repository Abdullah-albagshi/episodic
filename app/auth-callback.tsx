import { Redirect } from "expo-router";

/**
 * Landing route for the native Google sign-in redirect
 * (episodic://auth-callback). The auth browser session hands the URL to
 * lib/auth.ts, so this screen only sends the user back to the app.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
