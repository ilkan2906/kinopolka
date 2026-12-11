-- КиноПолка — миграция v11.
-- Свои статусы у каждого пользователя и советы друзьям.
-- Выполните этот файл в Supabase → SQL Editor → Run. Скрипт безопасно
-- запускать повторно.

-- ---------------------------------------------------------------------------
-- 1. Статусы пользователей
-- ---------------------------------------------------------------------------

-- Каждый лист живёт со своим набором статусов. Встроенные статусы сохраняют
-- прежние id («watched», «want», …), свои получают id вида «status:<uuid>».
-- Поэтому первичный ключ составной: один и тот же встроенный id есть у
-- каждого владельца.
create table if not exists public.status_defs (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  id text not null,
  label text not null,
  color text not null default '#9b8cff',
  sort_order integer not null default 0,
  built_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, id)
);

create index if not exists status_defs_owner_idx
  on public.status_defs(owner_id, sort_order);

alter table public.status_defs enable row level security;

-- Названия статусов нужны при просмотре чужого листа, поэтому читают все
-- вошедшие. Менять набор может только его владелец.
drop policy if exists status_defs_read on public.status_defs;
create policy status_defs_read on public.status_defs
  for select to authenticated
  using (true);

drop policy if exists status_defs_insert on public.status_defs;
create policy status_defs_insert on public.status_defs
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists status_defs_update on public.status_defs;
create policy status_defs_update on public.status_defs
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists status_defs_delete on public.status_defs;
create policy status_defs_delete on public.status_defs
  for delete to authenticated
  using (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 2. Советы друзьям
-- ---------------------------------------------------------------------------

-- Совет хранит снимок тайтла: он останется читаемым, даже если отправитель
-- удалит тайтл из своей полки. Состояние: new → kept | declined | added.
create table if not exists public.recommendations (
  id text primary key,
  from_user_id uuid not null references public.profiles(id) on delete cascade,
  to_user_id uuid not null references public.profiles(id) on delete cascade,
  movie_id text,
  title text not null,
  original_title text default '',
  type text default 'movie',
  year integer default 0,
  genres text[] default '{}',
  country text default '',
  overview text default '',
  poster_url text default '',
  duration_min integer,
  tmdb_id integer,
  tmdb_kind text,
  comment text default '',
  status text not null default 'new',
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create index if not exists recommendations_to_idx
  on public.recommendations(to_user_id, status, created_at desc);

alter table public.recommendations enable row level security;

drop policy if exists recommendations_read on public.recommendations;
create policy recommendations_read on public.recommendations
  for select to authenticated
  using (from_user_id = auth.uid() or to_user_id = auth.uid());

drop policy if exists recommendations_insert on public.recommendations;
create policy recommendations_insert on public.recommendations
  for insert to authenticated
  with check (from_user_id = auth.uid());

-- Ответить на совет (оставить, отклонить, добавить) может только получатель.
drop policy if exists recommendations_update on public.recommendations;
create policy recommendations_update on public.recommendations
  for update to authenticated
  using (to_user_id = auth.uid())
  with check (to_user_id = auth.uid());

drop policy if exists recommendations_delete on public.recommendations;
create policy recommendations_delete on public.recommendations
  for delete to authenticated
  using (from_user_id = auth.uid() or to_user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 3. Проверка
-- ---------------------------------------------------------------------------

-- После выполнения должны существовать обе таблицы.
-- select count(*) from public.status_defs;
-- select count(*) from public.recommendations;
