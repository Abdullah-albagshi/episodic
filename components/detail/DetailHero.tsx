import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, View } from "react-native";
import type { ShowStatus } from "../../lib/types";
import { FadeIn, PressableScale } from "../motion";
import { Poster, ProgressBar, Skeleton } from "../ui";

export const STATUS_ICONS: Record<ShowStatus, keyof typeof Ionicons.glyphMap> = {
  watching: "play",
  plan: "bookmark",
  paused: "pause",
  completed: "checkmark-done",
  dropped: "close-circle",
};

/** Poster + title block that sits over the bottom of the backdrop. */
export function DetailHero({
  posterPath,
  title,
  meta,
  rating,
  badge,
  children,
}: {
  posterPath: string | null;
  title: string;
  meta: (string | null | undefined)[];
  rating?: { average: number; count: number } | null;
  badge?: string | null;
  children?: ReactNode;
}) {
  const metaItems = meta.filter(Boolean) as string[];
  return (
    <FadeIn className="px-4" offset={12}>
      <View className="flex-row items-end">
        <View
          className="rounded-2xl"
          style={{
            shadowColor: "#000",
            shadowOpacity: 0.5,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 8 },
            elevation: 10,
          }}
        >
          <Poster
            path={posterPath}
            size="w342"
            title={title}
            className="w-[112px] aspect-[2/3] rounded-2xl border border-white/10"
          />
        </View>
        <View className="flex-1 ml-4 pb-1">
          {badge ? (
            <View className="self-start mb-2 rounded-full bg-primary/20 border border-primary/30 px-2.5 py-0.5">
              <Text className="text-primary text-[11px] font-bold">{badge}</Text>
            </View>
          ) : null}
          <Text
            className="text-text text-[24px] leading-[29px] font-extrabold"
            style={{ letterSpacing: -0.4 }}
            numberOfLines={3}
          >
            {title}
          </Text>
          {metaItems.length ? (
            <View className="flex-row flex-wrap items-center mt-1.5">
              {metaItems.map((m, i) => (
                <Text key={`${m}-${i}`} className="text-muted text-[13px]">
                  {i > 0 ? "  ·  " : ""}
                  {m}
                </Text>
              ))}
            </View>
          ) : null}
          {rating && rating.count > 0 ? (
            <View className="flex-row items-center mt-2 self-start rounded-full bg-warning/15 px-2 py-0.5">
              <Ionicons name="star" size={12} color="#f5a524" />
              <Text className="text-warning text-xs font-bold ml-1">
                {rating.average.toFixed(1)}
              </Text>
              <Text className="text-muted text-[11px] ml-1">
                ({rating.count.toLocaleString()})
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {children}
    </FadeIn>
  );
}

/** "22 of 25 watched" card with an animated bar. */
export function WatchProgress({
  watched,
  total,
}: {
  watched: number;
  total: number;
}) {
  const { t } = useTranslation();
  const pct = total > 0 ? Math.round((watched / total) * 100) : 0;
  return (
    <View className="mt-4 bg-surface rounded-2xl px-4 py-3 border border-white/5">
      <View className="flex-row items-baseline justify-between mb-2">
        <Text className="text-text text-[13px] font-semibold">
          {t("show.episodesWatched", { watched, total })}
        </Text>
        <Text
          className={`text-[13px] font-bold ${pct === 100 ? "text-success" : "text-primary"}`}
        >
          {pct}%
        </Text>
      </View>
      <ProgressBar value={watched} total={total} height={8} />
    </View>
  );
}

/** Big pill showing the current status; opens the status sheet. */
export function StatusButton({
  status,
  onPress,
}: {
  status: ShowStatus;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <PressableScale
      onPress={onPress}
      hapticKind="light"
      accessibilityRole="button"
      accessibilityLabel={`${t("show.status")}: ${t(`status.${status}`)}`}
      className="flex-1 rounded-2xl overflow-hidden"
    >
      <LinearGradient
        colors={["#8b6bff", "#6a46f5"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          height: 48,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
        }}
      >
        <Ionicons name={STATUS_ICONS[status]} size={16} color="#fff" />
        <Text className="text-white font-bold text-[15px] mx-2">
          {t(`status.${status}`)}
        </Text>
        <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.8)" />
      </LinearGradient>
    </PressableScale>
  );
}

/** "Add to library" pill used when the title isn't tracked yet. */
export function AddButton({
  label,
  pending,
  disabled,
  onPress,
}: {
  label: string;
  pending: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || pending}
      hapticKind="success"
      accessibilityRole="button"
      className={`flex-1 rounded-2xl overflow-hidden ${disabled ? "opacity-50" : ""}`}
    >
      <LinearGradient
        colors={["#8b6bff", "#6a46f5"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          height: 48,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        }}
      >
        {pending ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Ionicons name="add" size={20} color="#fff" />
        )}
        <Text className="text-white font-bold text-[15px]">{label}</Text>
      </LinearGradient>
    </PressableScale>
  );
}

/** Mirrors `DetailHero` + actions, for the page skeleton. */
export function DetailHeroSkeleton({ withProgress = true }: { withProgress?: boolean }) {
  return (
    <View className="px-4">
      <View className="flex-row items-end">
        <Skeleton width={112} radius={16} style={{ aspectRatio: 2 / 3 }} />
        <View className="flex-1 ml-4 pb-1 gap-2">
          <Skeleton height={24} width="85%" radius={8} />
          <Skeleton height={14} width="60%" radius={6} />
          <Skeleton height={18} width={70} radius={9} />
        </View>
      </View>
      {withProgress ? <Skeleton height={62} radius={16} className="mt-4" /> : null}
      <Skeleton height={48} radius={16} className="mt-3" />
    </View>
  );
}
