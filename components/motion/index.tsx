import { cssInterop } from "nativewind";
import { useEffect, useRef, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  View,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { haptic } from "../../lib/haptics";

/** The native driver isn't available on web; Animated falls back to JS there. */
export const NATIVE_DRIVER = Platform.OS !== "web";
export const IS_WEB = Platform.OS === "web";

/** Animated.View that understands NativeWind `className`. */
export const AnimatedView = Animated.View;
cssInterop(AnimatedView, { className: "style" });

const AnimatedPressableBase = Animated.createAnimatedComponent(Pressable);
cssInterop(AnimatedPressableBase, { className: "style" });

let reducedMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((v) => {
    reducedMotion = v;
  })
  .catch(() => {});
AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => {
  reducedMotion = v;
});

export function prefersReducedMotion() {
  return reducedMotion;
}

/**
 * Fades and lifts its children in on mount. `index` staggers list items
 * (capped so long lists don't wait).
 */
export function FadeIn({
  children,
  index = 0,
  delay = 0,
  offset = 8,
  duration = 260,
  className,
  style,
}: {
  children: ReactNode;
  index?: number;
  delay?: number;
  offset?: number;
  duration?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  if (IS_WEB) {
    // CSS animation: no per-frame JS on phones.
    const d = delay + Math.min(index, 8) * 40;
    return (
      <View
        className={`ep-fade-in ${className ?? ""}`}
        style={[
          d || duration !== 260
            ? ({ animationDelay: `${d}ms`, animationDuration: `${duration}ms` } as object)
            : null,
          style,
        ]}
      >
        {children}
      </View>
    );
  }
  return (
    <NativeFadeIn
      index={index}
      delay={delay}
      offset={offset}
      duration={duration}
      className={className}
      style={style}
    >
      {children}
    </NativeFadeIn>
  );
}

function NativeFadeIn({
  children,
  index = 0,
  delay = 0,
  offset = 8,
  duration = 260,
  className,
  style,
}: {
  children: ReactNode;
  index?: number;
  delay?: number;
  offset?: number;
  duration?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const v = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reducedMotion) return;
    const anim = Animated.timing(v, {
      toValue: 1,
      duration,
      delay: delay + Math.min(index, 8) * 40,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE_DRIVER,
    });
    anim.start();
    return () => anim.stop();
  }, [v, delay, index, duration]);

  return (
    <AnimatedView
      className={className}
      style={[
        {
          opacity: v,
          transform: [
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [offset, 0],
              }),
            },
          ],
        },
        style,
      ]}
    >
      {children}
    </AnimatedView>
  );
}

type ScalePressableProps = Omit<PressableProps, "style" | "children"> & {
  children: ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** How far to shrink while pressed. */
  scaleTo?: number;
  /** Haptic to play on press (none by default). */
  hapticKind?: Parameters<typeof haptic>[0] | false;
};

/**
 * Pressable that springs down slightly while held, like native iOS cards.
 */
export function PressableScale({
  children,
  className,
  style,
  scaleTo = 0.97,
  hapticKind = false,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  ...rest
}: ScalePressableProps) {
  if (IS_WEB) {
    // Plain Pressable + CSS :active scale. No JS animation on touch, which
    // keeps iOS Safari responding to the first tap.
    return (
      <Pressable
        {...rest}
        disabled={disabled}
        className={`ep-press ${scaleTo < 0.95 ? "ep-press-strong" : ""} ${className ?? ""}`}
        style={style}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={(e: GestureResponderEvent) => {
          if (hapticKind) haptic(hapticKind);
          onPress?.(e);
        }}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <NativePressableScale
      {...rest}
      className={className}
      style={style}
      scaleTo={scaleTo}
      hapticKind={hapticKind}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={onPress}
      disabled={disabled}
    >
      {children}
    </NativePressableScale>
  );
}

function NativePressableScale({
  children,
  className,
  style,
  scaleTo = 0.97,
  hapticKind = false,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  ...rest
}: ScalePressableProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const to = (value: number) =>
    Animated.spring(scale, {
      toValue: value,
      useNativeDriver: NATIVE_DRIVER,
      speed: 40,
      bounciness: value === 1 ? 6 : 0,
    }).start();

  return (
    <AnimatedPressableBase
      {...rest}
      disabled={disabled}
      className={className}
      style={[{ transform: [{ scale }] }, style]}
      onPressIn={(e: GestureResponderEvent) => {
        if (!disabled) to(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        to(1);
        onPressOut?.(e);
      }}
      onPress={(e: GestureResponderEvent) => {
        if (hapticKind) haptic(hapticKind);
        onPress?.(e);
      }}
    >
      {children}
    </AnimatedPressableBase>
  );
}

/**
 * A quick "pop" (scale 1 → 1.25 → 1) whenever `trigger` changes after mount.
 * Used for check marks so marking an episode feels tactile.
 */
export function usePop(trigger: unknown) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reducedMotion) return;
    v.setValue(0.6);
    Animated.spring(v, {
      toValue: 1,
      useNativeDriver: NATIVE_DRIVER,
      speed: 18,
      bounciness: 14,
    }).start();
  }, [trigger, v]);
  return v;
}

/** Animated number 0..1 that eases toward `value` (progress bars, rings). */
export function useAnimatedProgress(value: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: value,
      duration: reducedMotion ? 0 : 600,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [value, v]);
  return v;
}
