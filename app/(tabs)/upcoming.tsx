import { useRouter } from "expo-router";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { SectionList, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FadeIn, PressableScale } from "../../components/motion";
import {
  EmptyState,
  ErrorState,
  errorMessage,
  Poster,
  PosterRowSkeleton,
  ScreenTitle,
  SectionHeader,
  SkeletonList,
} from "../../components/ui";
import { formatShortWeekdayDate } from "../../lib/dates";
import { useUpcoming } from "../../lib/queries";
import type { Episode, Show } from "../../lib/types";

type Row = { show: Show; episode: Episode };

const DAY_MS = 86_400_000;

const BUCKETS = [
  "Released last week",
  "Today",
  "Tomorrow",
  "This week",
  "This month",
  "Later this year",
  "Later",
] as const;
type Bucket = (typeof BUCKETS)[number];

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function airDayStart(airDate: string): number {
  return startOfLocalDay(new Date(airDate + "T00:00:00"));
}

function bucketFor(airDate: string, now: Date): Bucket | null {
  const day = airDayStart(airDate);
  const today = startOfLocalDay(now);
  const tomorrow = today + DAY_MS;
  const lastWeek = today - 7 * DAY_MS;
  const dow = now.getDay();
  const daysToNextMonday = (8 - dow) % 7 || 7;
  const endOfWeek = today + daysToNextMonday * DAY_MS;
  const endOfMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    1
  ).getTime();
  const endOfYear = new Date(now.getFullYear() + 1, 0, 1).getTime();

  if (day < today) return day >= lastWeek ? "Released last week" : null;
  if (day === today) return "Today";
  if (day === tomorrow) return "Tomorrow";
  if (day < endOfWeek) return "This week";
  if (day < endOfMonth) return "This month";
  if (day < endOfYear) return "Later this year";
  return "Later";
}

export default function UpcomingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: rows, isLoading, isError, error, refetch } = useUpcoming();
  const todayYmd = useMemo(() => {
    const n = new Date();
    const p = (x: number) => String(x).padStart(2, "0");
    return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`;
  }, []);

  const sections = useMemo(() => {
    if (!rows) return [];
    const now = new Date();
    const map = new Map<Bucket, Row[]>();
    for (const row of rows) {
      if (!row.episode.air_date) continue;
      const bucket = bucketFor(row.episode.air_date, now);
      if (!bucket) continue;
      const list = map.get(bucket);
      if (list) list.push(row);
      else map.set(bucket, [row]);
    }
    return BUCKETS.filter((b) => map.has(b)).map((b) => ({
      title: b,
      data: map.get(b)!,
    }));
  }, [rows]);

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={["top"]}>
      <ScreenTitle
        title={t("upcoming.title")}
        subtitle={t("upcoming.subtitle")}
      />
      {isLoading ? (
        <SkeletonList
          count={6}
          gap={10}
          render={() => <PosterRowSkeleton posterWidth={60} posterHeight={88} />}
        />
      ) : isError ? (
        <ErrorState
          title={t("upcoming.errorTitle")}
          message={errorMessage(error)}
          onRetry={() => refetch()}
          retryLabel={t("common.tryAgain")}
        />
      ) : sections.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title={t("upcoming.emptyTitle")}
          subtitle={t("upcoming.emptySubtitle")}
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(r) =>
            `${r.show.id}:${r.episode.season}:${r.episode.number}`
          }
          contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 10 }}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          renderSectionHeader={({ section }) => (
            <SectionHeader title={section.title} count={section.data.length} />
          )}
          renderItem={({ item, index }) => {
            const d = new Date(item.episode.air_date + "T00:00:00");
            const today = item.episode.air_date === todayYmd;
            return (
              <FadeIn index={index}>
                <PressableScale
                  onPress={() => router.push(`/show/${item.show.id}`)}
                  scaleTo={0.98}
                  accessibilityRole="button"
                  className="flex-row items-center bg-surface rounded-3xl overflow-hidden border border-white/5"
                >
                  <Poster
                    path={item.show.poster_path}
                    size="w185"
                    title={item.show.title}
                    className="w-[60px] h-[88px]"
                  />
                  <View className="flex-1 px-3 py-2">
                    <Text numberOfLines={1} className="text-text font-bold text-[15px]">
                      {item.show.title}
                    </Text>
                    <Text className="text-primary text-[13px] font-semibold mt-0.5" numberOfLines={1}>
                      S{item.episode.season} · E{item.episode.number}
                      {item.episode.title ? (
                        <Text className="text-muted font-normal">{`  ${item.episode.title}`}</Text>
                      ) : null}
                    </Text>
                    <Text className="text-muted text-xs mt-1">
                      {formatShortWeekdayDate(item.episode.air_date!)}
                    </Text>
                  </View>
                  <View
                    className={`w-[52px] h-[56px] mr-3 rounded-2xl items-center justify-center ${
                      today ? "bg-primary" : "bg-surface2"
                    }`}
                  >
                    <Text className={`text-[10px] font-bold uppercase ${today ? "text-white" : "text-muted"}`}>
                      {d.toLocaleDateString(undefined, { month: "short" })}
                    </Text>
                    <Text className={`text-[20px] font-extrabold ${today ? "text-white" : "text-text"}`}>
                      {d.getDate()}
                    </Text>
                  </View>
                </PressableScale>
              </FadeIn>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}
