import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { IS_WEB, NATIVE_DRIVER, prefersReducedMotion } from "../motion";

/**
 * One shared clock drives every shimmer on screen, so all the bones sweep in
 * sync (like iOS / YouTube) instead of each running its own timer.
 */
const progress = new Animated.Value(0);
let users = 0;
let loop: Animated.CompositeAnimation | null = null;

function retain() {
  users += 1;
  if (users === 1 && !prefersReducedMotion()) {
    progress.setValue(0);
    loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1300,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: NATIVE_DRIVER,
      })
    );
    loop.start();
  }
}

function release() {
  users = Math.max(0, users - 1);
  if (users === 0) {
    loop?.stop();
    loop = null;
  }
}

/**
 * A shimmering placeholder block. Give it the exact size of the real element
 * so swapping in the content causes no layout shift.
 */
export function Skeleton({
  width,
  height,
  radius = 10,
  className = "",
  style,
}: {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  if (IS_WEB) {
    // CSS keyframes: the sweep runs on the compositor with zero JS per frame.
    return (
      <View
        aria-hidden
        className={`bg-surface2 overflow-hidden ${className}`}
        style={[{ width, height, borderRadius: radius }, style]}
      >
        <View className="ep-shimmer" style={StyleSheet.absoluteFill}>
          <LinearGradient
            colors={[
              "rgba(255,255,255,0)",
              "rgba(255,255,255,0.07)",
              "rgba(255,255,255,0)",
            ]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
      </View>
    );
  }
  return (
    <NativeSkeleton
      width={width}
      height={height}
      radius={radius}
      className={className}
      style={style}
    />
  );
}

function NativeSkeleton({
  width,
  height,
  radius = 10,
  className = "",
  style,
}: {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [w, setW] = useState(0);
  useEffect(() => {
    retain();
    return release;
  }, []);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-Math.max(w, 1), Math.max(w, 1)],
  });

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      className={`bg-surface2 overflow-hidden ${className}`}
      style={[{ width, height, borderRadius: radius }, style]}
    >
      {w > 0 ? (
        <Animated.View
          style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}
        >
          <LinearGradient
            colors={[
              "rgba(255,255,255,0)",
              "rgba(255,255,255,0.07)",
              "rgba(255,255,255,0)",
            ]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Lines of text-height skeletons; the last line is shorter, like a paragraph. */
export function SkeletonText({
  lines = 3,
  lineHeight = 12,
  gap = 8,
  lastWidth = "60%",
}: {
  lines?: number;
  lineHeight?: number;
  gap?: number;
  lastWidth?: DimensionValue;
}) {
  return (
    <View style={{ gap }}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          height={lineHeight}
          radius={6}
          width={i === lines - 1 ? lastWidth : "100%"}
        />
      ))}
    </View>
  );
}

/* ---------- Screen-shaped skeletons (mirror the real layouts) ---------- */

/** Mirrors `EpisodeProgressCard`. */
export function ProgressCardSkeleton() {
  return (
    <View className="flex-row bg-surface rounded-3xl overflow-hidden border border-white/5">
      <Skeleton width={88} radius={0} style={{ alignSelf: "stretch", minHeight: 136 }} />
      <View className="flex-1 p-3">
        <Skeleton height={16} width="70%" radius={6} />
        <Skeleton height={60} radius={14} className="mt-2.5" />
        <View className="flex-row items-center mt-3">
          <Skeleton height={6} radius={3} style={{ flex: 1 }} />
          <Skeleton height={10} width={34} radius={4} className="ml-2" />
        </View>
      </View>
    </View>
  );
}

/** Mirrors the poster rows used by Upcoming, History and Search. */
export function PosterRowSkeleton({
  posterWidth = 56,
  posterHeight = 84,
  lines = 2,
}: {
  posterWidth?: number;
  posterHeight?: number;
  lines?: number;
}) {
  return (
    <View className="flex-row items-center bg-surface rounded-3xl overflow-hidden border border-white/5">
      <Skeleton width={posterWidth} height={posterHeight} radius={0} />
      <View className="flex-1 p-3 gap-2">
        <Skeleton height={14} width="65%" radius={6} />
        <Skeleton height={12} width="45%" radius={6} />
        {lines > 2 ? <Skeleton height={10} width="85%" radius={5} /> : null}
      </View>
    </View>
  );
}

/** Mirrors `LibraryCompactRow`. */
export function CompactRowSkeleton() {
  return (
    <View className="flex-row items-center py-2.5">
      <Skeleton width={36} height={54} radius={8} />
      <View className="flex-1 ml-3 gap-1.5">
        <Skeleton height={13} width="55%" radius={6} />
        <Skeleton height={10} width="30%" radius={5} />
        <Skeleton height={6} radius={3} />
      </View>
    </View>
  );
}

/** Mirrors `LibraryGridItem`. */
export function PosterTileSkeleton() {
  return (
    <View style={{ flex: 1 }}>
      <Skeleton style={{ width: "100%", aspectRatio: 2 / 3 }} radius={14} />
      <Skeleton height={10} width="80%" radius={5} className="mt-2" />
    </View>
  );
}

/** Mirrors an episode row on the show screen. */
export function EpisodeRowSkeleton() {
  return (
    <View className="flex-row items-center px-4 py-2">
      <Skeleton width={104} height={58} radius={12} />
      <View className="flex-1 ml-3 gap-2">
        <Skeleton height={13} width="80%" radius={6} />
        <Skeleton height={10} width="45%" radius={5} />
      </View>
      <Skeleton width={28} height={28} radius={14} className="ml-2" />
    </View>
  );
}

/** A stack of `count` copies of a row skeleton with a gap. */
export function SkeletonList({
  count = 5,
  gap = 12,
  padding = 16,
  render,
}: {
  count?: number;
  gap?: number;
  padding?: number;
  render: (i: number) => React.ReactNode;
}) {
  return (
    <View style={{ padding, gap }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ opacity: 1 - i * (0.6 / Math.max(count, 1)) }}>
          {render(i)}
        </View>
      ))}
    </View>
  );
}

/** Grid of poster tiles, laid out like the Library grid. */
export function PosterGridSkeleton({
  columns = 3,
  rows = 3,
}: {
  columns?: number;
  rows?: number;
}) {
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 16 }}>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={{ flexDirection: "row", gap: 12 }}>
          {Array.from({ length: columns }, (_, c) => (
            <PosterTileSkeleton key={c} />
          ))}
        </View>
      ))}
    </View>
  );
}
