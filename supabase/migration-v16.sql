-- КиноПолка — миграция v16.
-- Где смотрели на сайте (обычный плеер или комната wparty), чтобы
-- «Продолжить просмотр» открывал то же самое и ту же комнату.
-- Вставьте целиком в Supabase → SQL Editor → Run. Повторный запуск безопасен.

alter table public.movies
  add column if not exists watch_mode text,
  add column if not exists wparty_url text;

comment on column public.movies.watch_mode is 'Источник просмотра: player или wparty';
comment on column public.movies.wparty_url is 'Ссылка на комнату wparty для этого тайтла';

notify pgrst, 'reload schema';
