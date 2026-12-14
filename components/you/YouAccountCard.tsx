import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Text, View } from "react-native";
import { Button, errorMessage } from "../ui";
import { signOut } from "../../lib/auth";
import { SignInForm } from "../account/SignInForm";
import { cloudEnabled } from "../../lib/supabase";
import { syncNow, useSyncStore } from "../../lib/sync";

function timeAgo(ts: number, t: TFunction) {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return t("account.justNow");
  if (mins < 60) return t("account.minutesAgo", { count: mins });
  return t("account.hoursAgo", { count: Math.floor(mins / 60) });
}

/** Account + cloud sync card for the Settings tab. */
export function YouAccountCard() {
  const { t } = useTranslation();
  const session = useSyncStore((s) => s.session);
  const status = useSyncStore((s) => s.status);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const syncError = useSyncStore((s) => s.error);
  const pending = useSyncStore((s) => s.pending);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(
    null
  );

  async function run(action: () => Promise<void | string>) {
    setBusy(true);
    setMessage(null);
    try {
      const text = await action();
      if (text) setMessage({ text, error: false });
    } catch (e) {
      setMessage({ text: errorMessage(e), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="bg-surface rounded-3xl p-4 mb-4 border border-white/5">
      <Text className="text-text font-semibold mb-3">{t("account.title")}</Text>

      {!cloudEnabled ? (
        <Text className="text-muted text-sm leading-5">
          {t("account.notConfigured")}
        </Text>
      ) : session ? (
        <>
          <View className="flex-row items-center gap-2 mb-1">
            <Ionicons name="person-circle-outline" size={20} color="#f2f2f7" />
            <Text className="text-text flex-1" numberOfLines={1}>
              {session.user.email}
            </Text>
          </View>
          <View className="flex-row items-center gap-2 mb-3">
            <Ionicons
              name={
                status === "error"
                  ? "alert-circle-outline"
                  : status === "syncing"
                  ? "sync-outline"
                  : "cloud-done-outline"
              }
              size={16}
              color={status === "error" ? "#ff5c8a" : "#9a9ab0"}
            />
            <Text
              className={`text-sm flex-1 ${
                status === "error" ? "text-accent" : "text-muted"
              }`}
            >
              {status === "syncing"
                ? t("account.syncing")
                : status === "error"
                ? syncError ?? t("account.syncFailed")
                : lastSyncedAt
                ? t("account.syncedAgo", { when: timeAgo(lastSyncedAt, t) })
                : t("account.notSyncedYet")}
              {pending > 0 && status !== "syncing"
                ? ` · ${t("account.pending", { count: pending })}`
                : ""}
            </Text>
          </View>
          <Button
            label={t("account.syncNow")}
            icon="sync-outline"
            variant="surface"
            onPress={() => syncNow()}
            disabled={status === "syncing"}
            className="mb-2"
          />
          <Button
            label={t("account.signOut")}
            icon="log-out-outline"
            variant="surface"
            onPress={() => run(() => signOut())}
            disabled={busy}
          />
          <Text className="text-muted text-xs mt-3 leading-4">
            {t("account.signedOutNote")}
          </Text>
        </>
      ) : (
        <>
          <Text className="text-muted text-sm mb-3 leading-5">
            {t("account.hint")}
          </Text>
          <SignInForm />
        </>
      )}

      {message ? (
        <Text
          className={`text-sm mt-3 ${
            message.error ? "text-accent" : "text-success"
          }`}
        >
          {message.text}
        </Text>
      ) : null}
    </View>
  );
}
