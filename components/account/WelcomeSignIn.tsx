import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text } from "react-native";
import { BottomSheet } from "../ui";
import { SignInForm } from "./SignInForm";
import { kv } from "../../lib/kv";
import { supabase } from "../../lib/supabase";
import { useSyncStore } from "../../lib/sync";

const SEEN_KEY = "episodic.welcomeSignInSeen";

/**
 * Sign-in sheet shown once, the first time Home opens on a device that isn't
 * signed in. Dismissing it (or signing in) remembers that it was seen; the
 * same form stays available under You > Settings.
 */
export function WelcomeSignIn() {
  const { t } = useTranslation();
  const session = useSyncStore((s) => s.session);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      const [seen, { data }] = await Promise.all([
        kv.getItem(SEEN_KEY),
        supabase.auth.getSession(),
      ]);
      if (!cancelled && !seen && !data.session) setVisible(true);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  function dismiss() {
    setVisible(false);
    kv.setItem(SEEN_KEY, "1").catch(() => {});
  }

  useEffect(() => {
    if (session && visible) dismiss();
  }, [session, visible]);

  return (
    <BottomSheet visible={visible} onClose={dismiss} title={t("welcome.title")}>
      <Text className="text-muted text-sm mb-4 leading-5">
        {t("welcome.body")}
      </Text>
      <SignInForm />
      <Pressable onPress={dismiss} className="items-center py-3 mt-2">
        <Text className="text-muted font-semibold">{t("welcome.skip")}</Text>
      </Pressable>
    </BottomSheet>
  );
}
