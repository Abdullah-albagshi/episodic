"use client";

import { LogIn } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { googleSignInEnabled, signInWithEmail, signInWithGoogle, signUpWithEmail } from "@/lib/auth";
import { cn, errorMessage } from "@/lib/utils";
import { PasswordInput } from "./PasswordInput";

/** Email/password (and optional Google) sign-in, shared by Settings and the welcome sheet. */
export function SignInForm() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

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
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (email && password) void run(() => signInWithEmail(email, password));
      }}
    >
      {googleSignInEnabled && (
        <Button type="button" variant="secondary" className="mb-1 h-12 rounded-xl" disabled={busy} onClick={() => run(() => signInWithGoogle())}>
          {t("account.google")}
        </Button>
      )}
      <Input
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={t("account.email")}
        type="email"
        inputMode="email"
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="email"
        className="h-12 rounded-xl bg-secondary"
      />
      <PasswordInput
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder={t("account.password")}
        autoComplete="current-password"
      />
      <div className="mt-1 flex gap-2">
        <Button type="submit" className="h-12 flex-1 rounded-xl" disabled={busy || !email || !password}>
          <LogIn /> {t("account.signIn")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-12 flex-1 rounded-xl"
          disabled={busy || !email || password.length < 6}
          onClick={() =>
            run(async () => {
              const needsConfirm = await signUpWithEmail(email, password);
              return needsConfirm ? t("account.checkEmail") : undefined;
            })
          }
        >
          {t("account.signUp")}
        </Button>
      </div>
      {message && (
        <p className={cn("mt-2 text-sm", message.error ? "text-highlight" : "text-success")} role={message.error ? "alert" : "status"}>
          {message.text}
        </p>
      )}
    </form>
  );
}
