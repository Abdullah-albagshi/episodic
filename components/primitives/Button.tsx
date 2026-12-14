import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Text, View } from "react-native";
import { PressableScale } from "../motion";

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled,
  className = "",
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "surface" | "danger";
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  className?: string;
}) {
  const fg =
    variant === "primary"
      ? "text-white"
      : variant === "danger"
        ? "text-accent"
        : "text-text";
  const iconColor =
    variant === "primary" ? "#fff" : variant === "danger" ? "#ff5c8a" : "#f2f2f7";

  const content = (
    <>
      {icon ? <Ionicons name={icon} size={18} color={iconColor} /> : null}
      <Text className={`font-semibold text-[15px] ${fg}`}>{label}</Text>
    </>
  );

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      hapticKind="light"
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      className={`rounded-2xl overflow-hidden ${disabled ? "opacity-50" : ""} ${className}`}
    >
      {variant === "primary" ? (
        <LinearGradient
          colors={["#8b6bff", "#6a46f5"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            paddingHorizontal: 16,
            minHeight: 48,
          }}
        >
          {content}
        </LinearGradient>
      ) : (
        <View
          className={`flex-row items-center justify-center gap-2 px-4 min-h-[48px] ${
            variant === "danger"
              ? "bg-accent/15 border border-accent/25"
              : "bg-surface2 border border-white/5"
          }`}
        >
          {content}
        </View>
      )}
    </PressableScale>
  );
}

/** Round icon-only button, e.g. back / more on top bars. */
export function IconButton({
  icon,
  onPress,
  label,
  size = 40,
  variant = "glass",
  color = "#f2f2f7",
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  label: string;
  size?: number;
  variant?: "glass" | "surface";
  color?: string;
}) {
  return (
    <PressableScale
      onPress={onPress}
      hapticKind="selection"
      scaleTo={0.9}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`items-center justify-center rounded-full ${
        variant === "glass" ? "bg-black/45 border border-white/10" : "bg-surface"
      }`}
      style={{ width: size, height: size }}
    >
      <Ionicons name={icon} size={Math.round(size * 0.5)} color={color} />
    </PressableScale>
  );
}
