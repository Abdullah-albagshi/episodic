"use client";

import { User, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FadeImg } from "@/components/media";
import { Shimmer } from "@/components/States";
import { profileUrl, type TmdbCastMember, type TmdbGenre, type TmdbReview } from "@/lib/tmdb";
import { Star } from "lucide-react";

export type InfoFact = { icon: LucideIcon; label: string; value: string };

function SectionTitle({ children }: { children: string }) {
  return <h2 className="mb-3 text-[17px] font-bold">{children}</h2>;
}

/** Synopsis that clamps to a few lines with a "More" toggle. */
function Synopsis({ text }: { text: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const long = text.length > 220;
  return (
    <div>
      <p className={`text-[15px] leading-[22px] text-foreground/80 ${open || !long ? "" : "line-clamp-4"}`} dir="auto">
        {text}
      </p>
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} className="mt-1 font-semibold text-primary">
          {open ? t("show.less") : t("show.more")}
        </button>
      )}
    </div>
  );
}

/** Info content shared by shows and movies: synopsis, genres, facts, cast and reviews. */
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
    <div className="ep-fade-in grid gap-7 px-4 pt-5 pb-4">
      {overview && (
        <section>
          <SectionTitle>{t("show.synopsis")}</SectionTitle>
          <Synopsis text={overview} />
        </section>
      )}
      {!!genres?.length && (
        <div className="-mt-2 flex flex-wrap gap-2">
          {genres.map((g) => (
            <span key={g.id} className="rounded-full border border-foreground/10 bg-card px-3 py-1.5 text-[13px]">
              {g.name}
            </span>
          ))}
        </div>
      )}
      {facts.length > 0 && (
        <section>
          <SectionTitle>{t("show.details")}</SectionTitle>
          <div className="grid grid-cols-2 gap-3">
            {facts.map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-2xl border border-foreground/5 bg-card p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Icon className="size-3.5" /> {label}
                </p>
                <p className="mt-1.5 truncate font-semibold">{value}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      {castList.length > 0 && (
        <section>
          <SectionTitle>{t("show.cast")}</SectionTitle>
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4">
            {castList.map((c) => {
              const url = profileUrl(c.profile_path);
              return (
                <div key={`${c.id}-${c.character}`} className="w-[84px] shrink-0 snap-start text-center">
                  {url ? (
                    <FadeImg src={url} alt={c.name} className="mx-auto size-[72px] rounded-full border border-foreground/10" />
                  ) : (
                    <div className="mx-auto grid size-[72px] place-items-center rounded-full bg-secondary">
                      <User className="size-6 text-muted-foreground" />
                    </div>
                  )}
                  <p className="mt-2 line-clamp-2 text-xs font-semibold">{c.name}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{c.character}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {reviewList.length > 0 && (
        <section>
          <SectionTitle>{`${t("show.reviews")} (${reviewCount ?? reviewList.length})`}</SectionTitle>
          <div className="grid gap-3">
            {reviewList.map((r) => (
              <article key={r.id} className="rounded-2xl border border-foreground/5 bg-card p-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-8 place-items-center rounded-full bg-primary/20 font-bold text-primary">
                    {r.author.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="flex-1 truncate font-semibold">{r.author}</span>
                  {r.author_details?.rating != null && (
                    <span className="flex items-center gap-1 text-xs font-bold text-warning">
                      <Star className="size-3 fill-warning" /> {r.author_details.rating}
                    </span>
                  )}
                </div>
                <p className="mt-3 line-clamp-6 text-sm leading-5 text-muted-foreground" dir="auto">
                  {r.content}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Mirrors InfoSections while details load. */
export function InfoSkeleton() {
  return (
    <div className="grid gap-7 px-4 pt-5" role="status" aria-label="Loading">
      <div className="grid gap-2.5">
        <Shimmer className="mb-1 h-[18px] w-28" />
        {[100, 96, 92, 60].map((w) => (
          <Shimmer key={w} className="h-3.5" style={{ width: `${w}%` }} />
        ))}
      </div>
      <div className="flex gap-2">
        {[80, 96, 70].map((w) => (
          <Shimmer key={w} className="h-[30px] rounded-full" style={{ width: w }} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Shimmer key={i} className="h-[62px] rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
