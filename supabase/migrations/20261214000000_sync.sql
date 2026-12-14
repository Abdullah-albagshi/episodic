-- Episodic cloud sync schema.
--
-- Mirrors the app's local SQLite tables (shows / episodes / settings) with a
-- user_id column, soft-delete tombstones and a server-set updated_at that the
-- app uses as its pull cursor. Every table is locked to its owner with RLS.

create table if not exists public.shows (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  media_type text not null default 'tv' check (media_type in ('tv', 'movie')),
  id bigint not null,
  title text not null,
  poster_path text,
  overview text,
  first_air_date text,
  status text not null default 'watching',
  added_at bigint not null,
  source text not null default 'manual',
  watched_at bigint,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, media_type, id)
);

create table if not exists public.episodes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  show_id bigint not null,
  season integer not null,
  number integer not null,
  title text,
  air_date text,
  watched_at bigint,
  still_path text,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, show_id, season, number)
);

create table if not exists public.settings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null,
  value text,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

create index if not exists shows_user_updated_idx on public.shows (user_id, updated_at);
create index if not exists episodes_user_updated_idx on public.episodes (user_id, updated_at);
create index if not exists settings_user_updated_idx on public.settings (user_id, updated_at);

-- The server owns updated_at so device clocks can't break the pull cursor.
create or replace function public.episodic_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists shows_touch on public.shows;
create trigger shows_touch before insert or update on public.shows
  for each row execute function public.episodic_touch_updated_at();
drop trigger if exists episodes_touch on public.episodes;
create trigger episodes_touch before insert or update on public.episodes
  for each row execute function public.episodic_touch_updated_at();
drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before insert or update on public.settings
  for each row execute function public.episodic_touch_updated_at();

alter table public.shows enable row level security;
alter table public.episodes enable row level security;
alter table public.settings enable row level security;

drop policy if exists "own shows" on public.shows;
create policy "own shows" on public.shows for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own episodes" on public.episodes;
create policy "own episodes" on public.episodes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Newer Supabase projects don't grant API roles access to new tables, so do it
-- explicitly. RLS above still limits every account to its own rows.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.shows, public.episodes, public.settings to authenticated;
