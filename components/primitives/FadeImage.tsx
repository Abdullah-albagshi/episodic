import { useRef, useState } from "react";
import {
  Animated,
  Image,
  StyleSheet,
  View,
  type ImageResizeMode,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { IS_WEB, NATIVE_DRIVER } from "../motion";

/**
 * Image that fades in once loaded over a placeholder of the same size, so
 * posters never pop in or shift the layout. Web uses a CSS transition.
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
  return (
    <View className={`bg-surface2 overflow-hidden ${className}`} style={style}>
      {IS_WEB ? (
        <WebImage uri={uri} resizeMode={resizeMode} />
      ) : (
        <NativeImage uri={uri} resizeMode={resizeMode} />
      )}
      {children}
    </View>
  );
}

export function WebImage({
  uri,
  resizeMode = "cover",
}: {
  uri: string;
  resizeMode?: ImageResizeMode;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <Image
      source={{ uri }}
      resizeMode={resizeMode}
      onLoad={() => setLoaded(true)}
      className="ep-img"
      style={[StyleSheet.absoluteFill, { opacity: loaded ? 1 : 0, width: "100%", height: "100%" }]}
    />
  );
}

export function NativeImage({
  uri,
  resizeMode = "cover",
  duration = 220,
}: {
  uri: string;
  resizeMode?: ImageResizeMode;
  duration?: number;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  return (
    <Animated.Image
      source={{ uri }}
      resizeMode={resizeMode}
      onLoad={() =>
        Animated.timing(opacity, {
          toValue: 1,
          duration,
          useNativeDriver: NATIVE_DRIVER,
        }).start()
      }
      style={[StyleSheet.absoluteFill, { opacity, width: "100%", height: "100%" }]}
    />
  );
}
