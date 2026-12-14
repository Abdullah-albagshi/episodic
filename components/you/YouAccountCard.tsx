import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Pressable, Text, TextInput, View } from "react-native";
import { Button, errorMessage } from "../ui";
import {
  signInWithEmail,
  signInWithGoogle,
  signOut,
  signUpWithEmail,
} from "../../lib/auth";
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

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    <View className="bg-surface rounded-2xl p-4 mb-4">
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
          <Button
            label={t("account.google")}
            icon="logo-google"
            variant="surface"
            onPress={() => run(() => signInWithGoogle())}
            disabled={busy}
            className="mb-3"
          />
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder={t("account.email")}
            placeholderTextColor="#9a9ab0"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            className="bg-surface2 text-text rounded-xl px-3 py-3 mb-2"
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={t("account.password")}
            placeholderTextColor="#9a9ab0"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="password"
            className="bg-surface2 text-text rounded-xl px-3 py-3 mb-3"
          />
          <View className="flex-row gap-2">
            <Button
              label={t("account.signIn")}
              icon="log-in-outline"
              onPress={() => run(() => signInWithEmail(email, password))}
              disabled={busy || !email || !password}
              className="flex-1"
            />
            <Pressable
              onPress={() =>
                run(async () => {
                  const needsConfirm = await signUpWithEmail(email, password);
                  return needsConfirm ? t("account.checkEmail") : undefined;
                })
              }
              disabled={busy || !email || password.length < 6}
              className={`flex-1 rounded-xl px-4 py-3 items-center justify-center bg-surface2 ${
                busy || !email || password.length < 6 ? "opacity-50" : ""
              }`}
            >
              <Text className="text-text font-semibold">
                {t("account.signUp")}
              </Text>
            </Pressable>
          </View>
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
