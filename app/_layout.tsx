import "../global.css";
import "react-native-gesture-handler";

import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { I18nextProvider } from "react-i18next";
import { ErrorState, errorMessage, Loading } from "../components/ui";
import { initDb } from "../lib/db";
import i18n, { initI18n, setAppLocale } from "../lib/i18n";
import { queryClient } from "../lib/queries";
import { LOCALE_SETTING, useAppStore } from "../lib/store";
import { getSetting } from "../lib/db";
import { startSync } from "../lib/sync";

/** Pulled cloud changes: refresh every query and re-read settings. */
async function onRemoteChange() {
  await useAppStore.getState().hydrate();
  const locale = useAppStore.getState().locale;
  if (i18n.language !== locale) await setAppLocale(locale);
  await queryClient.invalidateQueries();
}

/**
 * On web the stack hides the screen underneath with display:none, which
 * throws away its scroll position (and unmounts the swipe pages). A
 * transparent presentation keeps Library / Search exactly as they were; the
 * detail page is opaque, so it still covers them fully.
 */
const detailOptions = {
  headerShown: false,
  ...(Platform.OS === "web"
    ? { presentation: "containedTransparentModal" as const, animation: "none" as const }
    : null),
};

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<unknown>(null);
  const hydrate = useAppStore((s) => s.hydrate);

  const bootstrap = useCallback(async () => {
    setInitError(null);
    setReady(false);
    try {
      await initDb();
      const savedLocale = await getSetting(LOCALE_SETTING);
      await initI18n(savedLocale);
      await hydrate();
      // Cloud sync is optional; a failure here must not block the app.
      startSync(() => {
        onRemoteChange().catch((e) => console.warn("Refresh failed", e));
      }).catch((e) => console.warn("Sync start failed", e));
    } catch (e) {
      console.warn("Startup failed", e);
      setInitError(e);
    } finally {
      setReady(true);
    }
  }, [hydrate]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  if (!ready) {
    return (
      <View className="flex-1 bg-bg">
        <StatusBar style="light" />
        <Loading />
      </View>
    );
  }

  if (initError) {
    return (
      <View className="flex-1 bg-bg items-center justify-center">
        <StatusBar style="light" />
        <ErrorState
          icon="cloud-offline-outline"
          title="Couldn't start Episodic"
          message={errorMessage(
            initError,
            "Something went wrong while loading your data."
          )}
          onRetry={() => bootstrap()}
        />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="light" />
          {/* On wide (desktop) browsers keep the app a comfortable column. */}
          <View
            style={{
              flex: 1,
              width: "100%",
              maxWidth: 1024,
              alignSelf: "center",
              backgroundColor: "#0b0b12",
            }}
          >
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: "#0b0b12" },
              headerTintColor: "#f2f2f7",
              headerShadowVisible: false,
              contentStyle: { backgroundColor: "#0b0b12" },
              animation: "slide_from_right",
              gestureEnabled: true,
              fullScreenGestureEnabled: true,
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="show/[id]" options={detailOptions} />
            <Stack.Screen name="movie/[id]" options={detailOptions} />
            <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
            <Stack.Screen
              name="import"
              options={{ title: "Import from TV Time", presentation: "modal" }}
            />
          </Stack>
          </View>
        </QueryClientProvider>
      </I18nextProvider>
    </GestureHandlerRootView>
  );
}
