import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { supabase } from "./supabase";

/** Google needs a provider set up in Supabase, so it is opt-in per build. */
export const googleSignInEnabled =
  process.env.EXPO_PUBLIC_GOOGLE_SIGNIN === "1";

function client() {
  if (!supabase) throw new Error("Cloud sync is not configured");
  return supabase;
}

export async function signInWithEmail(email: string, password: string) {
  const { error } = await client().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
}

/** Returns true when the account still needs its email confirmed. */
export async function signUpWithEmail(
  email: string,
  password: string
): Promise<boolean> {
  const { data, error } = await client().auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo:
        Platform.OS === "web" && typeof window !== "undefined"
          ? window.location.origin
          : undefined,
    },
  });
  if (error) throw error;
  return !data.session;
}

/**
 * Google sign-in. Web redirects the page and supabase-js finishes the login
 * when it comes back. Native opens an auth browser session and exchanges the
 * returned code itself.
 */
export async function signInWithGoogle() {
  const sb = client();
  if (Platform.OS === "web") {
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) throw error;
    return;
  }

  const redirectTo = Linking.createURL("auth-callback");
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") return;
  const { queryParams } = Linking.parse(result.url);
  const code = queryParams?.code;
  if (typeof code !== "string") {
    const desc = queryParams?.error_description;
    throw new Error(typeof desc === "string" ? desc : "Google sign-in failed");
  }
  const { error: exchangeError } = await sb.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
}

export async function signOut() {
  const { error } = await client().auth.signOut();
  if (error) throw error;
}
