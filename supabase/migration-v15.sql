-- КиноПолка — миграция v15.
-- Где досмотрели тайтл: сезон, серия, минута и когда последний раз смотрели
-- на сайте (для вкладки «Продолжить просмотр»).
-- Вставьте целиком в Supabase → SQL Editor → Run. Повторный запуск безопасен.

alter table public.movies
  add column if not exists watch_season integer,
  add column if not exists watch_episode integer,
  add column if not exists watch_minute integer,
  add column if not exists watched_at timestamptz;

comment on column public.movies.watch_season is 'Сезон, на котором остановились при просмотре на сайте';
comment on column public.movies.watch_episode is 'Серия, на которой остановились';
comment on column public.movies.watch_minute is 'Минута, на которой остановились';
comment on column public.movies.watched_at is 'Когда последний раз смотрели на сайте (ISO) — для сортировки списка продолжения';

notify pgrst, 'reload schema';
