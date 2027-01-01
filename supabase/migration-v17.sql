-- КиноПолка — миграция v17.
-- Пересмотры тайтла: массив объектов [{ startDate, endDate }] — дата начала и
-- дата окончания каждого повторного просмотра. Первый просмотр по-прежнему
-- хранится в start_date / end_date.
-- Вставьте целиком в Supabase → SQL Editor → Run. Повторный запуск безопасен.

alter table public.movies
  add column if not exists rewatches jsonb not null default '[]'::jsonb;

comment on column public.movies.rewatches is
  'Пересмотры тайтла: [{"startDate":"ГГГГ-ММ-ДД","endDate":"ГГГГ-ММ-ДД"}, ...]';

notify pgrst, 'reload schema';
