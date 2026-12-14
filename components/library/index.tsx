import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { LibraryFilter, LibraryView } from "../../lib/store";
import { useTapGuard } from "../../lib/tapGuard";
import type { LibraryEntry } from "../../lib/types";
import { PressableScale } from "../motion";
import { BottomSheet, Poster, ProgressBar } from "../ui";

const pad = (n: number) => String(n).padStart(2, "0");

const VIEW_OPTIONS: {
  view: LibraryView;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { view: "list", label: "List", icon: "list-outline" },
  { view: "compact", label: "Compact list", icon: "reorder-four-outline" },
  { view: "grid", label: "Grid", icon: "grid-outline" },
];

/**
 * Three-dots trigger that opens a bottom sheet with Library layout options.
 * A sheet stays on-screen on small phones; a popover near the top often clips.
 */
export function LibraryOptionsMenu({
  value,
  onChange,
}: {
  value: LibraryView;
  onChange: (view: LibraryView) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={8}
        className="items-center justify-center rounded-full w-9 h-9 bg-surface active:opacity-70"
      >
        <Ionicons name="ellipsis-horizontal" size={18} color="#f2f2f7" />
      </Pressable>

      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="View"
      >
        <View className="gap-1">
          {VIEW_OPTIONS.map(({ view, label, icon }) => {
            const active = view === value;
            return (
              <Pressable
                key={view}
                onPress={() => {
                  onChange(view);
                  setOpen(false);
                }}
                className={`flex-row items-center h-12 px-3 rounded-xl gap-3 ${
                  active ? "bg-primary/15" : "active:bg-surface2"
                }`}
              >
                <Ionicons
                  name={icon}
                  size={18}
                  color={active ? "#7c5cff" : "#9a9ab0"}
                />
                <Text
                  className={`flex-1 font-medium ${
                    active ? "text-primary" : "text-text"
                  }`}
                >
                  {label}
                </Text>
                {active ? (
                  <Ionicons name="checkmark" size={18} color="#7c5cff" />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </>
  );
}

/**
 * Status filter presented as a bottom drawer (built on the reusable
 * `BottomSheet`), which is friendlier on small screens than a crowded row of
 * chips. Selecting a status applies it and closes the drawer.
 */
export function LibraryFilterDrawer({
  visible,
  onClose,
  value,
  filters,
  labels,
  counts,
  onChange,
}: {
  visible: boolean;
  onClose: () => void;
  value: LibraryFilter;
  filters: LibraryFilter[];
  labels: Record<LibraryFilter, string>;
  counts: Record<LibraryFilter, number>;
  onChange: (filter: LibraryFilter) => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Filter by status">
      <View className="gap-1">
        {filters.map((f) => {
          const active = f === value;
          return (
            <Pressable
              key={f}
              onPress={() => {
                onChange(f);
                onClose();
              }}
              className={`flex-row items-center justify-between h-12 px-3 rounded-xl ${
                active ? "bg-primary/15" : "active:bg-surface2"
              }`}
            >
              <Text
                className={`font-medium ${
                  active ? "text-primary" : "text-text"
                }`}
              >
                {labels[f]}
              </Text>
              <View className="flex-row items-center gap-3">
                <Text className="text-xs text-muted">{counts[f]}</Text>
                {active ? (
                  <Ionicons name="checkmark" size={18} color="#7c5cff" />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

/** Poster tile used by the grid layout, with a thin progress strip. */
export function LibraryGridItem({
  entry,
  columns,
  onPress,
}: {
  entry: LibraryEntry;
  columns: number;
  onPress: () => void;
}) {
  const tap = useTapGuard();
  const { watchedCount, totalCount } = entry;
  const pct = totalCount > 0 ? Math.min(1, watchedCount / totalCount) : 0;
  return (
    <PressableScale
      onPressIn={tap.onPressIn}
      onPress={(e) => {
        if (!tap.wasTap(e)) return;
        onPress();
      }}
      scaleTo={0.95}
      accessibilityRole="button"
      accessibilityLabel={entry.show.title}
      className="flex-1"
      style={{ maxWidth: `${100 / columns}%` }}
    >
      <View className="rounded-2xl overflow-hidden border border-white/5">
        <Poster
          path={entry.show.poster_path}
          title={entry.show.title}
          className="w-full aspect-[2/3]"
        />
        {totalCount > 0 && entry.show.media_type !== "movie" ? (
          <View className="absolute left-0 right-0 bottom-0 h-1 bg-black/50">
            <View
              className={pct >= 1 ? "h-full bg-success" : "h-full bg-primary"}
              style={{ width: `${pct * 100}%` }}
            />
          </View>
        ) : null}
        {entry.next ? (
          <View className="absolute top-1.5 right-1.5 rounded-full bg-black/70 px-1.5 py-0.5">
            <Text className="text-white text-[10px] font-bold">
              {totalCount - watchedCount}
            </Text>
          </View>
        ) : null}
      </View>
      <Text
        numberOfLines={1}
        className="text-text text-xs mt-1.5 font-medium"
      >
        {entry.show.title}
      </Text>
    </PressableScale>
  );
}

/** Dense single-line row used by the compact layout. */
export function LibraryCompactRow({
  entry,
  onPress,
}: {
  entry: LibraryEntry;
  onPress: () => void;
}) {
  const tap = useTapGuard();
  const { show, next, watchedCount, totalCount } = entry;
  return (
    <Pressable
      onPressIn={tap.onPressIn}
      onPress={(e) => {
        if (!tap.wasTap(e)) return;
        onPress();
      }}
      className="flex-row items-center py-2.5 active:opacity-70"
    >
      <Poster
        path={show.poster_path}
        size="w185"
        title={show.title}
        className="w-9 h-[54px] rounded-md"
      />
      <View className="flex-1 ml-3">
        <Text numberOfLines={1} className="font-medium text-text">
          {show.title}
        </Text>
        <Text numberOfLines={1} className="text-muted text-xs mt-0.5">
          {next ? `S${pad(next.season)}·E${pad(next.number)} · ` : ""}
          {watchedCount}/{totalCount}
        </Text>
        <View className="mt-1.5">
          <ProgressBar value={watchedCount} total={totalCount} />
        </View>
      </View>
      <Ionicons
        name="chevron-forward"
        size={16}
        color="#9a9ab0"
        style={{ marginLeft: 8 }}
      />
    </Pressable>
  );
}
