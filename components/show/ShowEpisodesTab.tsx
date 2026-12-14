import { Ionicons } from "@expo/vector-icons";
import { memo, useEffect, useRef } from "react";
import { ActivityIndicator, Animated, Pressable, Text, View } from "react-native";
import { formatDateYmd } from "../../lib/dates";
import { isEpisodeReleased } from "../../lib/episodes";
import { haptic } from "../../lib/haptics";
import type { Episode } from "../../lib/types";
import { NATIVE_DRIVER, PressableScale } from "../motion";
import { EpisodeStill, ProgressBar, WatchCheck } from "../ui";

export interface EpisodeSection {
  season: number;
  data: Episode[];
  watched: number;
  total: number;
  collapsed: boolean;
}

/** Collapsible season header with its own progress and "mark season" toggle. */
export const SeasonHeader = memo(SeasonHeaderImpl, (a, b) =>
  a.inLibrary === b.inLibrary &&
  a.pending === b.pending &&
  a.section.season === b.section.season &&
  a.section.watched === b.section.watched &&
  a.section.total === b.section.total &&
  a.section.collapsed === b.section.collapsed
);

function SeasonHeaderImpl({
  section,
  inLibrary,
  pending,
  onToggleCollapse,
  onToggleSeason,
}: {
  section: EpisodeSection;
  inLibrary: boolean;
  pending: boolean;
  onToggleCollapse: () => void;
  onToggleSeason: () => void;
}) {
  const s = section;
  const allWatched = s.watched === s.total && s.total > 0;
  const rotate = useRef(new Animated.Value(s.collapsed ? 0 : 1)).current;
  useEffect(() => {
    Animated.spring(rotate, {
      toValue: s.collapsed ? 0 : 1,
      useNativeDriver: NATIVE_DRIVER,
      speed: 24,
      bounciness: 4,
    }).start();
  }, [s.collapsed, rotate]);

  return (
    <View className="px-4 pt-4 pb-1">
      <View className="flex-row items-center bg-surface rounded-2xl pr-2 border border-white/5">
      <PressableScale
        onPress={() => {
          haptic("selection");
          onToggleCollapse();
        }}
        scaleTo={0.985}
        accessibilityRole="button"
        accessibilityState={{ expanded: !s.collapsed }}
        className="flex-1 flex-row items-center pl-3 py-3"
      >
        <Animated.View
          style={{
            transform: [
              {
                rotate: rotate.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0deg", "90deg"],
                }),
              },
            ],
          }}
        >
          <Ionicons name="chevron-forward" size={16} color="#9a9ab0" />
        </Animated.View>
        <View className="flex-1 ml-2.5">
          <View className="flex-row items-baseline">
            <Text className="text-text text-base font-bold">
              {s.season === 0 ? "Specials" : `Season ${s.season}`}
            </Text>
            <Text className="text-muted text-xs ml-2">
              {inLibrary ? `${s.watched}/${s.total}` : `${s.total} episodes`}
            </Text>
          </View>
          {inLibrary && s.total > 0 ? (
            <View className="mt-2 mr-2">
              <ProgressBar value={s.watched} total={s.total} height={4} />
            </View>
          ) : null}
        </View>
      </PressableScale>
        {inLibrary ? (
          <Pressable
            onPress={() => {
              if (pending) return;
              haptic(allWatched ? "light" : "success");
              onToggleSeason();
            }}
            disabled={pending}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={
              allWatched ? "Mark season unwatched" : "Mark season watched"
            }
            className="w-10 h-10 items-center justify-center active:opacity-70"
          >
            {pending ? (
              <ActivityIndicator color="#7c5cff" />
            ) : (
              <Ionicons
                name={allWatched ? "checkmark-done-circle" : "checkmark-circle-outline"}
                size={26}
                color={allWatched ? "#3ecf8e" : "#6b6b85"}
              />
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/**
 * One episode: still, title, dates and a watch toggle. Memoized on the fields
 * it shows, so toggling one episode doesn't re-render the whole list.
 */
export const EpisodeRow = memo(EpisodeRowImpl, (a, b) =>
  a.inLibrary === b.inLibrary &&
  a.pending === b.pending &&
  a.episode.watched_at === b.episode.watched_at &&
  a.episode.title === b.episode.title &&
  a.episode.air_date === b.episode.air_date &&
  a.episode.still_path === b.episode.still_path &&
  a.episode.season === b.episode.season &&
  a.episode.number === b.episode.number
);

function EpisodeRowImpl({
  episode: item,
  inLibrary,
  pending,
  onToggle,
}: {
  episode: Episode;
  inLibrary: boolean;
  pending: boolean;
  onToggle: () => void;
}) {
  const watched = item.watched_at != null;
  const watchedDate = watched ? formatDateYmd(item.watched_at!) : null;
  const released = isEpisodeReleased(item);
  const press = () => {
    if (!inLibrary || pending) return;
    haptic(watched ? "light" : "success");
    onToggle();
  };
  return (
    <Pressable
      onPress={press}
      disabled={!inLibrary || pending}
      accessibilityRole={inLibrary ? "checkbox" : undefined}
      accessibilityState={inLibrary ? { checked: watched, busy: pending } : undefined}
      accessibilityLabel={`Episode ${item.number}: ${item.title ?? ""}`}
      className="flex-row items-center px-4 py-2 active:bg-white/5"
    >
      <EpisodeStill
        path={item.still_path}
        className={`w-[104px] h-[58px] rounded-xl ${!released ? "opacity-60" : ""}`}
      >
        <View className="absolute left-1.5 bottom-1.5 rounded-md bg-black/70 px-1.5 py-0.5">
          <Text className="text-white text-[10px] font-bold">E{item.number}</Text>
        </View>
      </EpisodeStill>
      <View className="flex-1 ml-3">
        <Text
          numberOfLines={2}
          className={`text-[14px] font-semibold ${watched ? "text-muted" : "text-text"}`}
        >
          {item.title ?? `Episode ${item.number}`}
        </Text>
        <View className="flex-row items-center flex-wrap mt-1">
          {item.air_date ? (
            <Text className={`text-xs ${released ? "text-muted" : "text-warning"}`}>
              {released ? item.air_date : `Airs ${item.air_date}`}
            </Text>
          ) : (
            <Text className="text-muted text-xs">TBA</Text>
          )}
          {watchedDate ? (
            <View className="flex-row items-center ml-2">
              <Ionicons name="eye" size={11} color="#3ecf8e" />
              <Text className="text-success text-xs ml-1">{watchedDate}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {inLibrary ? (
        <View className="ml-2">
          <WatchCheck
            checked={watched}
            pending={pending}
            size={28}
          />
        </View>
      ) : null}
    </Pressable>
  );
}
