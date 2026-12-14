import { ReactNode, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NATIVE_DRIVER } from "../motion";

/**
 * Reusable bottom sheet. Backdrop fades while the sheet springs up from the
 * bottom; drag the handle down (or tap outside / hardware back) to close.
 * On wide screens it stays a centered card instead of spanning the window.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const progress = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const sheetHeight = useRef(400);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.setValue(0);
      Animated.spring(progress, {
        toValue: 1,
        useNativeDriver: NATIVE_DRIVER,
        damping: 22,
        stiffness: 220,
        mass: 0.9,
      }).start();
    } else if (mounted) {
      Animated.timing(progress, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: NATIVE_DRIVER,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > Math.min(140, sheetHeight.current * 0.3) || g.vy > 1.2) {
          onCloseRef.current();
        } else {
          Animated.spring(drag, {
            toValue: 0,
            useNativeDriver: NATIVE_DRIVER,
            bounciness: 6,
          }).start();
        }
      },
    })
  ).current;

  if (!mounted) return null;

  const translateY = Animated.add(
    progress.interpolate({ inputRange: [0, 1], outputRange: [600, 0] }),
    drag
  );

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "rgba(0,0,0,0.6)", opacity: progress },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityLabel="Close"
          />
        </Animated.View>
        <View style={{ flex: 1 }} pointerEvents="box-none" />
        <Animated.View
          onLayout={(e) => {
            sheetHeight.current = e.nativeEvent.layout.height;
          }}
          style={{
            transform: [{ translateY }],
            width: "100%",
            maxWidth: 560,
            alignSelf: "center",
          }}
        >
          <View
            className="bg-surface rounded-t-[28px] border-t border-x border-white/10"
            style={{ paddingBottom: Math.max(insets.bottom, 12) }}
          >
            <View {...pan.panHandlers} className="pt-3 pb-2 items-center">
              <View className="w-10 h-1.5 rounded-full bg-white/20" />
            </View>
            <View className="px-4 pb-4">
              {title ? (
                <Text className="text-text text-xl font-bold mb-3">{title}</Text>
              ) : null}
              {children}
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

export function ScreenTitle({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <View className="px-4 pt-3 pb-4 flex-row items-end">
      <View className="flex-1">
        <Text
          className="text-[32px] leading-[38px] font-extrabold text-text"
          style={{ letterSpacing: -0.6 }}
          accessibilityRole="header"
        >
          {title}
        </Text>
        {subtitle ? <Text className="mt-0.5 text-muted">{subtitle}</Text> : null}
      </View>
      {right ? <View className="ml-3 mb-1">{right}</View> : null}
    </View>
  );
}

/** Small uppercase list section header with an optional count chip. */
export function SectionHeader({
  title,
  count,
}: {
  title: string;
  count?: number;
}) {
  return (
    <View className="flex-row items-center mt-3 mb-0.5">
      <Text
        className="text-muted font-bold uppercase text-[12px]"
        style={{ letterSpacing: 0.8 }}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {count != null ? (
        <View className="ml-2 rounded-full bg-surface2 px-2 py-0.5">
          <Text className="text-muted text-[11px] font-semibold">{count}</Text>
        </View>
      ) : null}
    </View>
  );
}
