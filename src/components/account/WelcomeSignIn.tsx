"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Sheet } from "@/components/Sheet";
import { kv } from "@/lib/kv";
import { supabase } from "@/lib/supabase";
import { useSyncStore } from "@/lib/sync";
import { SignInForm } from "./SignInForm";

const SEEN_KEY = "episodic.welcomeSignInSeen";

/**
 * Sign-in sheet shown once, the first time Home opens on a device that isn't signed in.
 * Dismissing it (or signing in) remembers that it was seen; the same form stays under
 * You > Settings.
 */
export function WelcomeSignIn() {
  const { t } = useTranslation();
  const session = useSyncStore((s) => s.session);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      const [seen, { data }] = await Promise.all([kv.getItem(SEEN_KEY), supabase.auth.getSession()]);
      if (!cancelled && !seen && !data.session) setVisible(true);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    kv.setItem(SEEN_KEY, "1").catch(() => {});
  };

  return (
    <Sheet open={visible && !session} onOpenChange={(o) => !o && dismiss()} title={t("welcome.title")} description={t("welcome.body")}>
      <SignInForm />
      <button type="button" onClick={dismiss} className="mt-2 w-full py-3 font-semibold text-muted-foreground">
        {t("welcome.skip")}
      </button>
    </Sheet>
  );
}
