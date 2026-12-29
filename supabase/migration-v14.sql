-- КиноПолка — миграция v14.
-- Ссылка на видео для просмотра в карточке тайтла: Rutube, YouTube, VK Видео,
-- прямая ссылка на файл или произвольный iframe-адрес.
-- Вставьте целиком в Supabase → SQL Editor → Run. Повторный запуск безопасен.

alter table public.movies
  add column if not exists watch_url text;

comment on column public.movies.watch_url is
  'Ссылка на видео для просмотра в карточке (Rutube, YouTube, VK Видео, mp4…).';

-- Если раньше применялась версия с rutube_id — переносим значения и убираем колонку.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'movies' and column_name = 'rutube_id'
  ) then
    update public.movies
       set watch_url = 'https://rutube.ru/video/' || rutube_id || '/'
     where rutube_id is not null and watch_url is null;
    alter table public.movies drop column rutube_id;
  end if;
end $$;

notify pgrst, 'reload schema';
