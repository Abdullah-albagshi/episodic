import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { posterUrl } from "../../lib/tmdb";
import { FadeImage } from "./FadeImage";

export function Poster({
  path,
  size = "w342",
  className = "",
  title,
}: {
  path: string | null;
  size?: "w185" | "w342" | "w500";
  className?: string;
  title?: string;
}) {
  const url = posterUrl(path, size);
  if (url) {
    return <FadeImage uri={url} className={className} />;
  }
  return (
    <View className={`bg-surface2 items-center justify-center ${className}`}>
      <Ionicons name="film-outline" size={22} color="#6b6b85" />
      {title ? (
        <Text
          numberOfLines={2}
          className="text-muted text-[10px] text-center px-1 mt-1"
        >
          {title}
        </Text>
      ) : null}
    </View>
  );
}
