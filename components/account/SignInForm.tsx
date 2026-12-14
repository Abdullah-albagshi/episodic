import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, TextInput, View } from "react-native";
import { Button, errorMessage } from "../ui";
import {
  googleSignInEnabled,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "../../lib/auth";

/** Email/password (and optional Google) sign-in, shared by Settings and the welcome sheet. */
export function SignInForm() {
  const { t } = useTranslation();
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
    <View>
      {googleSignInEnabled ? (
        <Button
          label={t("account.google")}
          icon="logo-google"
          variant="surface"
          onPress={() => run(() => signInWithGoogle())}
          disabled={busy}
          className="mb-3"
        />
      ) : null}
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
          <Text className="text-text font-semibold">{t("account.signUp")}</Text>
        </Pressable>
      </View>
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
