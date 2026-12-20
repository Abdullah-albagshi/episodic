import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { kv } from "./kv";

/**
 * Supabase client for accounts and cloud sync.
 *
 * Configured from NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
 * (the project's publishable key, which is safe to ship: row-level security
 * limits every user to their own rows). When either is missing the app stays
 * local-only and `supabase` is null.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient | null =
  url && anonKey && typeof window !== "undefined"
    ? createClient(url, anonKey, {
        auth: {
          storage: kv,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
          flowType: "pkce",
        },
      })
    : null;

export const cloudEnabled = Boolean(url && anonKey);
