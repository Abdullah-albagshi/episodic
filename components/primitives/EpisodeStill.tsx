import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";
import { stillUrl } from "../../lib/tmdb";
import { FadeImage } from "./FadeImage";

/** Landscape episode still (16:9), with a tv-icon placeholder when missing. */
export function EpisodeStill({
  path,
  className = "",
  children,
}: {
  path: string | null;
  className?: string;
  children?: React.ReactNode;
}) {
  const url = stillUrl(path, "w300");
  if (url) {
    return (
      <FadeImage uri={url} className={className}>
        {children}
      </FadeImage>
    );
  }
  return (
    <View className={`bg-surface2 items-center justify-center ${className}`}>
      <Ionicons name="tv-outline" size={16} color="#6b6b85" />
      {children}
    </View>
  );
}
