import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Animated, Pressable, Text, View } from "react-native";
import { haptic } from "../../lib/haptics";
import { useTapGuard } from "../../lib/tapGuard";
import type { Episode, Show } from "../../lib/types";
import { PressableScale, usePop } from "../motion";
import { EpisodeStill } from "./EpisodeStill";
import { Poster } from "./Poster";
import { ProgressBar } from "./Progress";

/** Zero-padded "S05 · E04" episode label. */
export function episodeLabel(season: number, number: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `S${pad(season)} · E${pad(number)}`;
}

/** Round "mark watched" button with a pop + haptic when it fires. */
export function WatchCheck({
  checked = false,
  pending = false,
  onPress,
  size = 30,
  label,
}: {
  checked?: boolean;
  pending?: boolean;
  onPress?: () => void;
  size?: number;
  label?: string;
}) {
  const pop = usePop(checked);
  const mark = pending ? (
    <ActivityIndicator color="#7c5cff" />
  ) : (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: checked ? "#3ecf8e" : "transparent",
        borderWidth: checked ? 0 : 2,
        borderColor: "rgba(255,255,255,0.28)",
        transform: [{ scale: pop }],
      }}
    >
      {checked ? (
        <Ionicons name="checkmark" size={size * 0.6} color="#0b0b12" />
      ) : null}
    </Animated.View>
  );
  // Without onPress it's a visual only (the parent row handles the tap).
  if (!onPress) {
    return (
      <View
        className="items-center justify-center"
        style={{ width: size, height: size }}
      >
        {mark}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={pending}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, busy: pending }}
      accessibilityLabel={label}
      className="items-center justify-center active:opacity-70"
      style={{ width: size, height: size }}
    >
      {mark}
    </Pressable>
  );
}

/**
 * A rich library/continue-watching row: poster, title, an inset "next episode"
 * chip and a progress bar. `next` is null when the show is caught up.
 */
export function EpisodeProgressCard({
  show,
  next,
  watchedCount,
  totalCount,
  onPress,
  onMarkWatched,
  marking = false,
}: {
  show: Show;
  next: Episode | null;
  watchedCount: number;
  totalCount: number;
  onPress: () => void;
  onMarkWatched?: () => void;
  marking?: boolean;
}) {
  const tap = useTapGuard();
  const caughtUpLabel =
    show.status === "completed"
      ? "Completed"
      : totalCount > 0 && watchedCount >= totalCount
        ? "All caught up"
        : show.media_type === "movie"
          ? watchedCount > 0
            ? "Watched"
            : "Not watched yet"
          : "Nothing to watch yet";
  const remaining = Math.max(0, totalCount - watchedCount);

  return (
    <PressableScale
      onPressIn={tap.onPressIn}
      onPress={(e) => {
        if (!tap.wasTap(e)) return;
        onPress();
      }}
      scaleTo={0.98}
      accessibilityLabel={show.title}
      className="flex-row bg-surface rounded-3xl overflow-hidden border border-white/5"
    >
      <Poster
        path={show.poster_path}
        size="w185"
        title={show.title}
        className="w-[88px] self-stretch min-h-[136px]"
      />
      <View className="flex-1 p-3 justify-between">
        <View className="flex-row items-center">
          <Text
            numberOfLines={1}
            className="flex-1 text-text font-bold text-[15px]"
          >
            {show.title}
          </Text>
          {next && remaining > 1 ? (
            <Text className="text-muted text-[11px] ml-2">
              {remaining} left
            </Text>
          ) : null}
        </View>

        {next ? (
          <View className="flex-row items-center bg-surface2 rounded-2xl mt-2 overflow-hidden">
            <EpisodeStill
              path={next.still_path}
              className="w-[96px] h-[60px]"
            />
            <View className="flex-1 px-3 py-2">
              <Text className="text-primary font-bold text-[12px] tracking-wide">
                {episodeLabel(next.season, next.number)}
              </Text>
              <Text numberOfLines={1} className="text-text text-xs mt-0.5">
                {next.title ?? `Episode ${next.number}`}
              </Text>
            </View>
            {onMarkWatched ? (
              <View className="pr-3">
                <WatchCheck
                  pending={marking}
                  label={`Mark ${episodeLabel(next.season, next.number)} watched`}
                  onPress={() => {
                    if (marking) return;
                    haptic("success");
                    onMarkWatched();
                  }}
                />
              </View>
            ) : null}
          </View>
        ) : (
          <View className="flex-row items-center bg-success/10 rounded-2xl px-3 h-[44px] mt-2">
            <Ionicons name="checkmark-done" size={16} color="#3ecf8e" />
            <Text className="text-success text-xs font-semibold ml-2">
              {caughtUpLabel}
            </Text>
          </View>
        )}

        <View className="flex-row items-center mt-2.5">
          <View className="flex-1 mr-2">
            <ProgressBar value={watchedCount} total={totalCount} />
          </View>
          <Text className="text-muted text-[11px] tabular-nums">
            {watchedCount}/{totalCount}
          </Text>
        </View>
      </View>
    </PressableScale>
  );
}
