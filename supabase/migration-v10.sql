-- КиноПолка — миграция v10.
-- Выполните этот файл в Supabase → SQL Editor → Run (или примените через
-- Management API). Скрипт безопасно запускать повторно.

-- ---------------------------------------------------------------------------
-- 1. Очистка истории владельцем
-- ---------------------------------------------------------------------------

-- В ленте активности владелец полки может удалить события за выбранный
-- диапазон дат. Читать историю могут все, кому виден лист, а удалять —
-- только владелец. Правило проверяет функция public.is_owner().
drop policy if exists history_delete on public.history;
create policy history_delete on public.history
  for delete to authenticated
  using (public.is_owner());

-- ---------------------------------------------------------------------------
-- 2. Заметки с синхронизацией между устройствами
-- ---------------------------------------------------------------------------

-- Одна запись на пользователя: HTML из редактора заметок. Заметки личные:
-- их видит и удаляет только автор, даже владелец полки их не читает.
create table if not exists public.notes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  html text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.notes enable row level security;

drop policy if exists notes_read on public.notes;
create policy notes_read on public.notes
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notes_insert on public.notes;
create policy notes_insert on public.notes
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists notes_update on public.notes;
create policy notes_update on public.notes
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists notes_delete on public.notes;
create policy notes_delete on public.notes
  for delete to authenticated
  using (user_id = auth.uid());
