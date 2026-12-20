"use client";

import { CheckCircle2, CloudUpload, FileText, KeyRound, Loader2, PauseCircle, Search, Settings, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BackButton, useGoBack } from "@/components/detail/CollapsibleDetail";
import { Poster } from "@/components/media";
import { Sheet } from "@/components/Sheet";
import { EmptyState } from "@/components/States";
import { Button } from "@/components/ui/button";
import {
  collectTvTimeFiles,
  collectTvTimeFilesFromZip,
  type ImportPreview,
  type ImportProgress,
  type ImportSummary,
  type TvTimeFiles,
  type UnmatchedMovie,
  type UnmatchedShow,
} from "@/lib/import/tvtime";
import { useImportTvTime, usePreviewTvTimeImport, useRematchMovie, useRematchShow } from "@/lib/queries";
import { useHasTmdbKey } from "@/lib/store";
import { searchMovies, searchShows, type TmdbSearchResult } from "@/lib/tmdb";
import { errorMessage } from "@/lib/utils";

function formatRuntime(seconds: number | null): string | null {
  if (!seconds || seconds <= 0) return null;
  const totalHours = Math.floor(seconds / 3600);
  const months = Math.floor(totalHours / (24 * 30));
  const rem = totalHours - months * 24 * 30;
  const days = Math.floor(rem / 24);
  const hours = rem % 24;
  const parts: string[] = [];
  if (months) parts.push(`${months} mo`);
  if (days) parts.push(`${days} d`);
  parts.push(`${hours} h`);
  return parts.join(" ");
}

const isZip = (f: File) => f.name.toLowerCase().endsWith(".zip") || f.type.toLowerCase().includes("zip");

async function readImportFiles(list: FileList): Promise<TvTimeFiles | null> {
  const files = [...list];
  if (!files.length) return null;
  const zip = files.find(isZip);
  if (zip) return collectTvTimeFilesFromZip(await zip.arrayBuffer());
  const entries = await Promise.all(files.map(async (f) => ({ name: f.name || "export.csv", text: await f.text() })));
  return collectTvTimeFiles(entries);
}

const isCancel = (e: unknown) => (e as Error)?.name === "AbortError" || (e as Error)?.message === "Import cancelled";

type Phase = "idle" | "previewing" | "preview" | "importing" | "done";
type RematchTarget = { kind: "show"; item: UnmatchedShow } | { kind: "movie"; item: UnmatchedMovie } | null;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-2xl bg-card p-4">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Header({ title }: { title: string }) {
  const goBack = useGoBack();
  return (
    <header className="pt-safe sticky top-0 z-20 bg-background/95 backdrop-blur-md">
      <div className="flex h-[52px] items-center gap-2 px-3">
        <BackButton onClick={goBack} />
        <h1 className="flex-1 truncate text-[17px] font-bold">{title}</h1>
      </div>
    </header>
  );
}

export default function ImportScreen() {
  const router = useRouter();
  const hasKey = useHasTmdbKey();
  const importMutation = useImportTvTime();
  const previewMutation = usePreviewTvTimeImport();
  const rematchShowMut = useRematchShow();
  const rematchMovieMut = useRematchMovie();
  const fileInput = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [files, setFiles] = useState<TvTimeFiles | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [rematchTarget, setRematchTarget] = useState<RematchTarget>(null);

  const previewStats = useMemo(() => {
    if (!preview) return null;
    const showMatched = preview.shows.filter((s) => s.tmdbId != null).length;
    const movieMatched = preview.movies.filter((m) => m.tmdbId != null).length;
    return {
      showMatched,
      showUnmatched: preview.shows.length - showMatched,
      movieMatched,
      movieUnmatched: preview.movies.length - movieMatched,
    };
  }, [preview]);

  async function previewFiles(list: FileList | null) {
    if (!list) return;
    setError(null);
    setSummary(null);
    setPreview(null);
    try {
      const picked = await readImportFiles(list);
      if (!picked) return;
      setFiles(picked);
      setPhase("previewing");
      const controller = new AbortController();
      abortRef.current = controller;
      const result = await previewMutation.mutateAsync({ files: picked, onProgress: setProgress, signal: controller.signal });
      setPreview(result);
      setPhase("preview");
    } catch (e) {
      if (isCancel(e)) {
        setPhase("idle");
        setFiles(null);
      } else {
        setError(errorMessage(e, "Preview failed"));
        setPhase("idle");
      }
    } finally {
      setProgress(null);
      abortRef.current = null;
    }
  }

  async function runImport() {
    if (!files) return;
    setError(null);
    setPhase("importing");
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await importMutation.mutateAsync({ files, onProgress: setProgress, signal: controller.signal, concurrency: 4 });
      setSummary(result);
      setPhase("done");
    } catch (e) {
      if (isCancel(e)) {
        setError("Import cancelled. Anything already imported was kept.");
        setPhase(summary ? "done" : "preview");
      } else {
        setError(errorMessage(e, "Import failed"));
        setPhase("preview");
      }
    } finally {
      setProgress(null);
      abortRef.current = null;
    }
  }

  async function onRematchPick(tmdbId: number) {
    if (!rematchTarget || !summary) return;
    try {
      if (rematchTarget.kind === "show") {
        const matched = await rematchShowMut.mutateAsync({ entry: rematchTarget.item.entry, tmdbId });
        setSummary({ ...summary, matched: [...summary.matched, matched], unmatched: summary.unmatched.filter((u) => u.name !== rematchTarget.item.name) });
      } else {
        const matched = await rematchMovieMut.mutateAsync({ entry: rematchTarget.item.entry, tmdbId });
        setSummary({
          ...summary,
          moviesMatched: [...summary.moviesMatched, matched],
          moviesUnmatched: summary.moviesUnmatched.filter((u) => u.name !== rematchTarget.item.name),
        });
      }
      setRematchTarget(null);
    } catch (e) {
      setError(errorMessage(e, "Rematch failed"));
    }
  }

  const errorLine = error && <p className="mb-3 text-center text-highlight">{error}</p>;

  if (!hasKey) {
    return (
      <div>
        <Header title="Import from TV Time" />
        <EmptyState
          icon={KeyRound}
          title="TMDB key required"
          subtitle="Importing matches your shows against The Movie Database. Add an API key in Settings first."
          action={
            <Button asChild className="h-12 w-full rounded-xl">
              <Link href="/you">
                <Settings /> Go to Settings
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (phase === "previewing" || phase === "importing") {
    const pct = progress ? Math.round((progress.current / Math.max(progress.total, 1)) * 100) : 0;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-8 text-center">
        <Loader2 className="size-9 animate-spin text-primary" />
        <p className="mt-4 font-semibold">{phase === "previewing" ? "Previewing matches…" : "Importing…"}</p>
        {progress && (
          <>
            <p className="mt-1 text-muted-foreground">
              {progress.current} / {progress.total} · {progress.label}
            </p>
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
            </div>
          </>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          {phase === "previewing" ? "Looking up each title on TMDB without writing anything yet." : "Matching titles and restoring watched episodes in parallel."}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">Keep this screen open until it finishes.</p>
        <Button variant="secondary" className="mt-6 h-11 w-full rounded-xl" onClick={() => abortRef.current?.abort()}>
          <X /> Cancel
        </Button>
      </div>
    );
  }

  if (phase === "preview" && preview && previewStats) {
    return (
      <div>
        <Header title="Dry-run preview" />
        <div className="p-4">
          <section className="mb-4 rounded-2xl bg-card p-4">
            <p className="leading-5 text-muted-foreground">
              Nothing has been written yet. Review the proposed matches, then import for real, or pick a different file.
            </p>
            <p className="mt-3">
              Shows: {previewStats.showMatched} matched · {previewStats.showUnmatched} unmatched
            </p>
            <p className="mt-1">
              Movies: {previewStats.movieMatched} matched · {previewStats.movieUnmatched} unmatched
            </p>
            {formatRuntime(preview.totalRuntimeSeconds) && <p className="mt-2 text-primary">{formatRuntime(preview.totalRuntimeSeconds)} of watch time</p>}
          </section>
          <Section title="Shows">
            {preview.shows.slice(0, 40).map((s) => (
              <div key={s.name} className="flex justify-between gap-2 py-1.5">
                <span className="min-w-0 flex-1 truncate" dir="auto">
                  {s.name}
                  {s.matchTitle && s.matchTitle !== s.name && <span className="text-muted-foreground"> → {s.matchTitle}</span>}
                </span>
                <span className={s.tmdbId ? "text-success" : "text-warning"}>{s.tmdbId ? "ok" : "?"}</span>
              </div>
            ))}
            {preview.shows.length > 40 && <p className="mt-1 text-xs text-muted-foreground">…and {preview.shows.length - 40} more</p>}
          </Section>
          {preview.movies.length > 0 && (
            <Section title="Movies">
              {preview.movies.slice(0, 20).map((m) => (
                <div key={m.name} className="flex justify-between gap-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate" dir="auto">
                    {m.name}
                  </span>
                  <span className={m.tmdbId ? "text-success" : "text-warning"}>{m.tmdbId ? "ok" : "?"}</span>
                </div>
              ))}
            </Section>
          )}
          {errorLine}
          <div className="grid gap-2">
            <Button className="h-12 rounded-xl" onClick={runImport}>
              <CloudUpload /> Import for real
            </Button>
            <Button
              variant="secondary"
              className="h-12 rounded-xl"
              onClick={() => {
                setPreview(null);
                setFiles(null);
                setPhase("idle");
              }}
            >
              <FileText /> Pick a different file
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "done" && summary) {
    const totalWatched = summary.matched.reduce((n, m) => n + m.watched, 0);
    const runtimeLabel = formatRuntime(summary.totalRuntimeSeconds);
    return (
      <div>
        <Header title="Import from TV Time" />
        <div className="p-4">
          <section className="mb-4 flex flex-col items-center rounded-2xl bg-card p-4 text-center">
            {summary.cancelled ? <PauseCircle className="size-10 text-warning" /> : <CheckCircle2 className="ep-pop size-10 text-success" />}
            <p className="mt-2 text-lg font-bold">{summary.cancelled ? "Import cancelled" : "Import complete"}</p>
            <p className="mt-1 text-muted-foreground">
              {summary.matched.length} shows matched · {summary.episodeWatchCount ? `${totalWatched} of ${summary.episodeWatchCount}` : totalWatched} episodes restored
            </p>
            {runtimeLabel && <p className="mt-1 text-primary">{runtimeLabel} of watch time</p>}
          </section>
          {summary.matched.length > 0 && (
            <Section title={`Matched shows (${summary.matched.length})`}>
              {summary.matched.map((m) => {
                const partial = m.watched < m.expected;
                return (
                  <div key={m.name} className="flex justify-between gap-2 py-1.5">
                    <span className="min-w-0 flex-1 truncate" dir="auto">
                      {m.name}
                      {m.matchedTitle !== m.name && <span className="text-muted-foreground"> → {m.matchedTitle}</span>}
                    </span>
                    <span className={partial ? "text-warning" : "text-success"}>
                      {m.watched}
                      {partial ? `/${m.expected}` : ""}
                    </span>
                  </div>
                );
              })}
            </Section>
          )}
          {summary.moviesMatched?.length > 0 && (
            <Section title={`Matched movies (${summary.moviesMatched.length})`}>
              {summary.moviesMatched.map((m) => (
                <div key={m.name} className="flex justify-between gap-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate" dir="auto">
                    {m.name}
                    {m.matchedTitle !== m.name && <span className="text-muted-foreground"> → {m.matchedTitle}</span>}
                  </span>
                  <span className="text-success">{m.watched ? "watched" : "added"}</span>
                </div>
              ))}
            </Section>
          )}
          {summary.unmatched.length > 0 && (
            <Section title={`Shows not found (${summary.unmatched.length})`}>
              <p className="mb-2 text-xs text-muted-foreground">Tap Rematch to pick the correct TMDB title. Watched episodes from your export will be applied.</p>
              {summary.unmatched.map((u) => (
                <div key={u.name} className="flex items-center justify-between gap-2 border-b border-border py-2">
                  <span className="line-clamp-2 flex-1 text-warning" dir="auto">
                    {u.name}
                  </span>
                  <button type="button" onClick={() => setRematchTarget({ kind: "show", item: u })} className="rounded-full bg-primary/20 px-3 py-1.5 text-xs font-semibold text-primary">
                    Rematch
                  </button>
                </div>
              ))}
            </Section>
          )}
          {summary.moviesUnmatched?.length > 0 && (
            <Section title={`Movies not found (${summary.moviesUnmatched.length})`}>
              {summary.moviesUnmatched.map((u) => (
                <div key={u.name} className="flex items-center justify-between gap-2 border-b border-border py-2">
                  <span className="line-clamp-2 flex-1 text-warning" dir="auto">
                    {u.name}
                  </span>
                  <button type="button" onClick={() => setRematchTarget({ kind: "movie", item: u })} className="rounded-full bg-primary/20 px-3 py-1.5 text-xs font-semibold text-primary">
                    Rematch
                  </button>
                </div>
              ))}
            </Section>
          )}
          {summary.failed.length > 0 && (
            <Section title={`Errors (${summary.failed.length})`}>
              {summary.failed.map((f) => (
                <p key={f.name} className="py-1 text-xs text-highlight">
                  {f.name}: {f.error}
                </p>
              ))}
            </Section>
          )}
          {errorLine}
          <Button className="mt-2 h-12 w-full rounded-xl" onClick={() => router.replace("/library")}>
            Done
          </Button>
          <RematchSheet target={rematchTarget} busy={rematchShowMut.isPending || rematchMovieMut.isPending} onClose={() => setRematchTarget(null)} onPick={onRematchPick} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <Header title="Import from TV Time" />
      <div className="p-4">
        <section className="mb-4 rounded-2xl bg-card p-5">
          <CloudUpload className="size-8 text-primary" />
          <h2 className="mt-3 text-lg font-bold">Bring your history from TV Time</h2>
          <p className="mt-2 leading-5 text-muted-foreground">
            Pick your GDPR ZIP (or CSVs). Episodic first dry-runs the matches so you can review them, then imports in parallel. Unmatched titles can be rematched afterward.
          </p>
        </section>
        <section className="mb-4 grid gap-2 rounded-2xl bg-card p-4">
          {[
            "Request your data export from TV Time's GDPR download page.",
            "Select the original GDPR ZIP. No need to unzip it.",
            "Review the dry-run, then import. Rematch anything TMDB missed.",
          ].map((text, i) => (
            <div key={i} className="flex items-start gap-3">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/20 text-xs font-bold text-primary">{i + 1}</span>
              <p className="flex-1 leading-5 text-muted-foreground">{text}</p>
            </div>
          ))}
        </section>
        {errorLine}
        <Button className="h-12 w-full rounded-xl" onClick={() => fileInput.current?.click()}>
          <FileText /> Select GDPR ZIP or CSVs
        </Button>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept=".zip,.csv,application/zip,application/x-zip-compressed,text/csv"
          hidden
          onChange={(e) => {
            void previewFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

function RematchSheet({
  target,
  busy,
  onClose,
  onPick,
}: {
  target: RematchTarget;
  busy: boolean;
  onClose: () => void;
  onPick: (tmdbId: number) => void;
}) {
  return (
    <Sheet open={!!target} onOpenChange={(o) => !o && onClose()} title={`Rematch ${target?.kind === "movie" ? "movie" : "show"}`} description={`Original: ${target?.item.name ?? ""}`}>
      {target && <RematchSearch key={`${target.kind}:${target.item.name}`} target={target} busy={busy} onPick={onPick} />}
    </Sheet>
  );
}

function RematchSearch({ target, busy, onPick }: { target: NonNullable<RematchTarget>; busy: boolean; onPick: (tmdbId: number) => void }) {
  const [query, setQuery] = useState(target.item.name);
  const [results, setResults] = useState<TmdbSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (!query.trim()) return;
    const id = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        setResults(target.kind === "show" ? await searchShows(query) : await searchMovies(query));
      } catch (e) {
        setSearchError(errorMessage(e, "Search failed"));
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(id);
  }, [query, target]);

  return (
    <>
      <label className="mb-3 flex items-center gap-2 rounded-xl bg-card px-3">
        <Search className="size-[18px] text-muted-foreground" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search TMDB…" autoCorrect="off" className="h-12 flex-1 bg-transparent outline-none" />
        {searching && <Loader2 className="size-5 animate-spin text-primary" />}
      </label>
      {searchError && <p className="mb-2 text-highlight">{searchError}</p>}
      <div className="grid gap-2">
        {results.map((r) => (
          <button
            key={r.id}
            type="button"
            disabled={busy}
            onClick={() => onPick(r.id)}
            className="flex items-center overflow-hidden rounded-xl bg-card text-start active:opacity-80"
          >
            <Poster path={r.poster_path} size="w185" title={r.name} className="h-20 w-12 shrink-0" />
            <span className="min-w-0 flex-1 p-3">
              <span className="block truncate font-semibold" dir="auto">
                {r.name}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{r.first_air_date?.slice(0, 4) ?? "—"}</span>
            </span>
            {busy ? <Loader2 className="me-3 size-5 animate-spin text-primary" /> : <CheckCircle2 className="me-3 size-[22px] text-primary" />}
          </button>
        ))}
        {!searching && results.length === 0 && query.trim() && <p className="py-6 text-center text-muted-foreground">No results</p>}
      </div>
    </>
  );
}
