import { supabase } from "./supabase";

/** Google needs a provider set up in Supabase, so it is opt-in per build. */
export const googleSignInEnabled = process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === "1";

function client() {
  if (!supabase) throw new Error("Cloud sync is not configured");
  return supabase;
}

export async function signInWithEmail(email: string, password: string) {
  const { error } = await client().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** Returns true when the account still needs its email confirmed. */
export async function signUpWithEmail(email: string, password: string): Promise<boolean> {
  const { data, error } = await client().auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: window.location.origin },
  });
  if (error) throw error;
  return !data.session;
}

/** Google sign-in: redirects the page; supabase-js finishes the login when it comes back. */
export async function signInWithGoogle() {
  const { error } = await client().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin },
  });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await client().auth.signOut();
  if (error) throw error;
}
