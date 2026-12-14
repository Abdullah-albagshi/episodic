import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { ReactNode, useEffect, useRef } from "react";
import { Animated, Easing, Text, View } from "react-native";
import { FadeIn, IS_WEB, NATIVE_DRIVER } from "../motion";
import { Button } from "./Button";

function StateIcon({
  icon,
  tint,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
}) {
  return (
    <View className="items-center justify-center mb-5" style={{ width: 96, height: 96 }}>
      <View
        className="absolute rounded-full"
        style={{
          width: 96,
          height: 96,
          backgroundColor: tint,
          opacity: 0.08,
        }}
      />
      <View
        className="absolute rounded-full"
        style={{
          width: 72,
          height: 72,
          backgroundColor: tint,
          opacity: 0.12,
        }}
      />
      <LinearGradient
        colors={[`${tint}33`, `${tint}14`]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: 56,
          height: 56,
          borderRadius: 20,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
          borderColor: `${tint}40`,
        }}
      >
        <Ionicons name={icon} size={26} color={tint} />
      </LinearGradient>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  subtitle,
  action,
  compact = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  /** Less vertical padding, for use inside a scrolling page. */
  compact?: boolean;
}) {
  return (
    <FadeIn
      className={`items-center justify-center px-8 ${
        compact ? "py-10" : "flex-1 py-16"
      }`}
    >
      <StateIcon icon={icon} tint="#7c5cff" />
      <Text className="text-lg font-bold text-center text-text">{title}</Text>
      {subtitle ? (
        <Text className="mt-1.5 leading-5 text-center text-muted max-w-xs">
          {subtitle}
        </Text>
      ) : null}
      {action ? <View className="w-full max-w-xs mt-6">{action}</View> : null}
    </FadeIn>
  );
}

/** Small brand pulse, used only where no layout-shaped skeleton fits. */
export function Loading({ label }: { label?: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (IS_WEB) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.timing(v, {
          toValue: 0,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View
      className="items-center justify-center flex-1 py-16"
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? "Loading"}
    >
      <Animated.View
        className={IS_WEB ? "ep-pulse" : undefined}
        style={IS_WEB ? undefined : {
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
          transform: [
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.05] }) },
          ],
        }}
      >
        <LinearGradient
          colors={["#7c5cff", "#ff5c8a"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: 48,
            height: 48,
            borderRadius: 16,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="play" size={22} color="#fff" />
        </LinearGradient>
      </Animated.View>
      {label ? <Text className="mt-4 text-muted">{label}</Text> : null}
    </View>
  );
}

export function ErrorState({
  icon = "alert-circle-outline",
  title = "Something went wrong",
  message,
  onRetry,
  retryLabel = "Try again",
  action,
  compact = false,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <FadeIn
      className={`items-center justify-center px-8 ${
        compact ? "py-10" : "flex-1 py-16"
      }`}
    >
      <StateIcon icon={icon} tint="#ff5c8a" />
      <Text className="text-lg font-bold text-center text-text">{title}</Text>
      {message ? (
        <Text className="mt-1.5 leading-5 text-center text-muted max-w-xs">
          {message}
        </Text>
      ) : null}
      {action ? (
        <View className="w-full max-w-xs mt-6">{action}</View>
      ) : onRetry ? (
        <View className="w-full max-w-[220px] mt-6">
          <Button
            label={retryLabel}
            icon="refresh"
            variant="surface"
            onPress={onRetry}
          />
        </View>
      ) : null}
    </FadeIn>
  );
}

/** Normalize an unknown thrown value into a user-facing message. */
export function errorMessage(
  error: unknown,
  fallback = "Please try again."
): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return fallback;
}
