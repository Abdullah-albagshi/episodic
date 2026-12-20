"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { CloudOff } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { Toaster } from "sonner";
import { AppShell } from "@/components/AppShell";
import { ConfirmHost } from "@/components/ConfirmDialog";
import { ErrorState, LaunchScreen } from "@/components/States";
import { UpdateNotice } from "@/components/UpdateNotice";
import { initDb } from "@/lib/db";
import i18n, { setAppLocale } from "@/lib/i18n";
import { queryClient } from "@/lib/queries";
import { useAppStore } from "@/lib/store";
import { startSync } from "@/lib/sync";

/** Pulled cloud changes: refresh every query and re-read settings. */
async function onRemoteChange() {
  await useAppStore.getState().hydrate();
  await setAppLocale(useAppStore.getState().locale);
  await queryClient.invalidateQueries();
}

function AppToaster() {
  const locale = useAppStore((s) => s.locale);
  const dark = useAppStore((s) => s.dark);
  return (
    <Toaster
      position="top-center"
      dir={locale === "ar" ? "rtl" : "ltr"}
      theme={dark ? "dark" : "light"}
      richColors
      closeButton
      offset="max(env(safe-area-inset-top), 12px)"
      mobileOffset="max(env(safe-area-inset-top), 12px)"
      toastOptions={{ className: "font-[inherit]" }}
    />
  );
}

/** Opens the library and settings, then starts cloud sync. Resolves the startup error, if any. */
async function bootstrap(): Promise<unknown> {
  try {
    await initDb();
    await useAppStore.getState().hydrate();
    // Cloud sync is optional; a failure here must not block the app.
    startSync(() => {
      onRemoteChange().catch((e) => console.warn("Refresh failed", e));
    }).catch((e) => console.warn("Sync start failed", e));
    return null;
  } catch (e) {
    console.warn("Startup failed", e);
    return e;
  }
}

export function Providers({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<unknown>(null);

  const start = useCallback(() => {
    bootstrap().then((error) => {
      setInitError(error);
      setReady(true);
    });
  }, []);

  useEffect(() => {
    start();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    }
    // The library lives in localStorage; ask the browser not to evict it.
    void navigator.storage?.persist?.().catch(() => false);
  }, [start]);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        {!ready ? (
          <LaunchScreen />
        ) : initError ? (
          <ErrorState icon={CloudOff} title="Couldn't start Episodic" error={initError} onRetry={() => {
              setInitError(null);
              setReady(false);
              start();
            }} />
        ) : (
          <AppShell>{children}</AppShell>
        )}
        <ConfirmHost />
        <AppToaster />
        <UpdateNotice />
      </I18nextProvider>
    </QueryClientProvider>
  );
}
