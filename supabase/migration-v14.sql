-- КиноПолка — миграция v14.
-- Ссылка на ролик Rutube для просмотра прямо в карточке тайтла.
-- Вставьте целиком в Supabase → SQL Editor → Run. Повторный запуск безопасен.

alter table public.movies
  add column if not exists rutube_id text;

comment on column public.movies.rutube_id is
  'Идентификатор видео на Rutube (rutube.ru/video/<id>), найденный через /api/rutube.';

notify pgrst, 'reload schema';
