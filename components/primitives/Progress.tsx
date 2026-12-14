import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import { Animated, Text, View } from "react-native";
import type { ShowStatus } from "../../lib/types";
import { IS_WEB, useAnimatedProgress } from "../motion";

const STATUS_STYLES: Record<ShowStatus, string> = {
  watching: "bg-primary/20 text-primary",
  plan: "bg-warning/20 text-warning",
  paused: "bg-[#5b8def]/20 text-[#5b8def]",
  completed: "bg-success/20 text-success",
  dropped: "bg-muted/20 text-muted",
};

export function StatusPill({ status }: { status: ShowStatus }) {
  const { t } = useTranslation();
  return (
    <View
      className={`rounded-full px-2 py-0.5 ${STATUS_STYLES[status].split(" ")[0]}`}
    >
      <Text
        className={`text-[11px] font-semibold ${STATUS_STYLES[status].split(" ")[1]}`}
      >
        {t(`status.${status}`)}
      </Text>
    </View>
  );
}

/** Rounded progress track with an animated gradient fill. */
export function ProgressBar({
  value,
  total,
  height = 6,
}: {
  value: number;
  total: number;
  height?: number;
}) {
  const pct = total > 0 ? Math.min(1, value / total) : 0;
  const done = total > 0 && value >= total;
  const fill = (
    <LinearGradient
      colors={done ? ["#3ecf8e", "#2bb57a"] : ["#9b7bff", "#7c5cff"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={{ flex: 1 }}
    />
  );
  if (IS_WEB) {
    return (
      <View
        className="bg-white/10 rounded-full overflow-hidden w-full"
        style={{ height }}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: total, now: value }}
      >
        <View
          className="ep-width rounded-full overflow-hidden"
          style={{ height: "100%", width: `${pct * 100}%` }}
        >
          {fill}
        </View>
      </View>
    );
  }
  return <NativeBar pct={pct} height={height} value={value} total={total} fill={fill} />;
}

function NativeBar({
  pct,
  height,
  value,
  total,
  fill,
}: {
  pct: number;
  height: number;
  value: number;
  total: number;
  fill: React.ReactNode;
}) {
  const v = useAnimatedProgress(pct);
  return (
    <View
      className="bg-white/10 rounded-full overflow-hidden w-full"
      style={{ height }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: value }}
    >
      <Animated.View
        style={{
          height: "100%",
          borderRadius: 999,
          overflow: "hidden",
          width: v.interpolate({
            inputRange: [0, 1],
            outputRange: ["0%", "100%"],
          }),
        }}
      >
        {fill}
      </Animated.View>
    </View>
  );
}
