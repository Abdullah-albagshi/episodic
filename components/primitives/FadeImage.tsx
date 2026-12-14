import { useRef } from "react";
import {
  Animated,
  StyleSheet,
  View,
  type ImageResizeMode,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { NATIVE_DRIVER } from "../motion";

/**
 * Image that fades in once loaded over a placeholder of the same size, so
 * posters never pop in or shift the layout.
 */
export function FadeImage({
  uri,
  className = "",
  style,
  resizeMode = "cover",
  children,
}: {
  uri: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
  resizeMode?: ImageResizeMode;
  children?: React.ReactNode;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  return (
    <View className={`bg-surface2 overflow-hidden ${className}`} style={style}>
      <Animated.Image
        source={{ uri }}
        resizeMode={resizeMode}
        onLoad={() =>
          Animated.timing(opacity, {
            toValue: 1,
            duration: 220,
            useNativeDriver: NATIVE_DRIVER,
          }).start()
        }
        style={[StyleSheet.absoluteFill, { opacity, width: "100%", height: "100%" }]}
      />
      {children}
    </View>
  );
}
