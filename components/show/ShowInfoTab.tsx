import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, Text, View } from "react-native";
import {
  profileUrl,
  type TmdbCastMember,
  type TmdbGenre,
  type TmdbReview,
  type TmdbShowDetail,
} from "../../lib/tmdb";
import { FadeIn } from "../motion";
import { FadeImage, Skeleton, SkeletonText } from "../ui";

export type InfoFact = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
};

function SectionTitle({ children }: { children: string }) {
  return (
    <Text className="text-text text-[17px] font-bold mb-3" accessibilityRole="header">
      {children}
    </Text>
  );
}

/** Synopsis that clamps to a few lines with a "More" toggle. */
function Synopsis({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 220;
  return (
    <View>
      <Text className="text-[#c9c9d6] leading-[22px] text-[15px]" numberOfLines={open || !long ? undefined : 4}>
        {text}
      </Text>
      {long ? (
        <Pressable onPress={() => setOpen((o) => !o)} hitSlop={8} className="mt-1 self-start">
          <Text className="text-primary font-semibold">{open ? "Less" : "More"}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Info content shared by shows and movies: synopsis, genres, a facts grid,
 * cast carousel and reviews.
 */
export function InfoSections({
  overview,
  genres,
  facts,
  cast,
  reviews,
  reviewCount,
}: {
  overview?: string | null;
  genres?: TmdbGenre[];
  facts: InfoFact[];
  cast?: TmdbCastMember[];
  reviews?: TmdbReview[];
  reviewCount?: number;
}) {
  const { t } = useTranslation();
  const castList = (cast ?? []).slice(0, 16);
  const reviewList = (reviews ?? []).slice(0, 5);

  return (
    <FadeIn className="px-4 pt-5 pb-4 gap-7">
      {overview ? (
        <View>
          <SectionTitle>{t("show.synopsis")}</SectionTitle>
          <Synopsis text={overview} />
        </View>
      ) : null}

      {genres?.length ? (
        <View className="flex-row flex-wrap gap-2 -mt-2">
          {genres.map((g) => (
            <View key={g.id} className="rounded-full bg-surface border border-white/10 px-3 py-1.5">
              <Text className="text-text text-[13px]">{g.name}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {facts.length ? (
        <View>
          <SectionTitle>{t("show.details")}</SectionTitle>
          <View className="flex-row flex-wrap -m-1.5">
            {facts.map((f) => (
              <View key={f.label} className="w-1/2 p-1.5">
                <View className="bg-surface rounded-2xl p-3 border border-white/5">
                  <View className="flex-row items-center">
                    <Ionicons name={f.icon} size={14} color="#9a9ab0" />
                    <Text className="text-muted text-xs ml-1.5">{f.label}</Text>
                  </View>
                  <Text className="text-text font-semibold mt-1.5" numberOfLines={1}>
                    {f.value}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {castList.length > 0 ? (
        <View>
          <SectionTitle>{t("show.cast")}</SectionTitle>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingRight: 16 }}
            style={{ marginRight: -16 }}
          >
            {castList.map((c) => {
              const url = profileUrl(c.profile_path);
              return (
                <View key={`${c.id}-${c.character}`} className="w-[84px] items-center">
                  {url ? (
                    <FadeImage uri={url} className="w-[72px] h-[72px] rounded-full border border-white/10" />
                  ) : (
                    <View className="w-[72px] h-[72px] rounded-full bg-surface2 items-center justify-center">
                      <Ionicons name="person" size={24} color="#6b6b85" />
                    </View>
                  )}
                  <Text numberOfLines={2} className="text-text text-[12px] font-semibold text-center mt-2">
                    {c.name}
                  </Text>
                  <Text numberOfLines={2} className="text-muted text-[11px] text-center mt-0.5">
                    {c.character}
                  </Text>
                </View>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {reviewList.length > 0 ? (
        <View>
          <SectionTitle>
            {`${t("show.reviews")} (${reviewCount ?? reviewList.length})`}
          </SectionTitle>
          <View className="gap-3">
            {reviewList.map((r) => (
              <View key={r.id} className="bg-surface rounded-2xl p-4 border border-white/5">
                <View className="flex-row items-center">
                  <View className="w-8 h-8 rounded-full bg-primary/20 items-center justify-center">
                    <Text className="text-primary font-bold">
                      {r.author.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <Text className="text-text font-semibold ml-2.5 flex-1" numberOfLines={1}>
                    {r.author}
                  </Text>
                  {r.author_details?.rating != null ? (
                    <View className="flex-row items-center">
                      <Ionicons name="star" size={12} color="#f5a524" />
                      <Text className="text-warning text-xs font-bold ml-1">
                        {r.author_details.rating}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text className="text-muted text-sm mt-3 leading-5" numberOfLines={6}>
                  {r.content}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </FadeIn>
  );
}

export function ShowInfoTab({ detail }: { detail: TmdbShowDetail | null | undefined }) {
  if (!detail) {
    return (
      <Text className="text-muted text-center px-8 py-10">
        Show details unavailable.
      </Text>
    );
  }
  const episodeCount = (detail.seasons ?? [])
    .filter((s) => s.season_number > 0)
    .reduce((n, s) => n + (s.episode_count ?? 0), 0);
  const facts: InfoFact[] = [
    detail.vote_count > 0
      ? {
          icon: "star-outline" as const,
          label: "Rating",
          value: `${detail.vote_average.toFixed(1)} / 10`,
        }
      : null,
    detail.first_air_date
      ? { icon: "calendar-outline" as const, label: "First aired", value: detail.first_air_date }
      : null,
    detail.status ? { icon: "pulse-outline" as const, label: "Status", value: detail.status } : null,
    detail.number_of_seasons
      ? {
          icon: "layers-outline" as const,
          label: "Seasons",
          value: episodeCount
            ? `${detail.number_of_seasons} · ${episodeCount} eps`
            : String(detail.number_of_seasons),
        }
      : null,
  ].filter(Boolean) as InfoFact[];

  return (
    <InfoSections
      overview={detail.overview}
      genres={detail.genres}
      facts={facts}
      cast={detail.credits?.cast}
      reviews={detail.reviews?.results}
      reviewCount={detail.reviews?.results?.length}
    />
  );
}

/** Mirrors `InfoSections` while details load. */
export function InfoSkeleton() {
  return (
    <View className="px-4 pt-5 gap-7">
      <View>
        <Skeleton height={18} width={110} radius={6} className="mb-3" />
        <SkeletonText lines={4} lineHeight={13} gap={9} />
      </View>
      <View className="flex-row gap-2">
        <Skeleton height={30} width={80} radius={15} />
        <Skeleton height={30} width={96} radius={15} />
        <Skeleton height={30} width={70} radius={15} />
      </View>
      <View>
        <Skeleton height={18} width={90} radius={6} className="mb-3" />
        <View className="flex-row flex-wrap -m-1.5">
          {[0, 1, 2, 3].map((i) => (
            <View key={i} className="w-1/2 p-1.5">
              <Skeleton height={62} radius={16} />
            </View>
          ))}
        </View>
      </View>
      <View className="flex-row gap-3">
        {[0, 1, 2, 3].map((i) => (
          <View key={i} className="items-center w-[84px]">
            <Skeleton width={72} height={72} radius={36} />
            <Skeleton height={10} width={60} radius={5} className="mt-2" />
          </View>
        ))}
      </View>
    </View>
  );
}
