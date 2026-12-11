-- КиноПолка — режиссёры, актёры, возрастной рейтинг и рекомендации.
-- Выполните этот файл в Supabase → SQL Editor → Run. Скрипт безопасно
-- запускать повторно: уже существующие столбцы не пересоздаются.

alter table public.movies
  add column if not exists directors text[] not null default '{}';

alter table public.movies
  add column if not exists actors text[] not null default '{}';

alter table public.movies
  add column if not exists age_rating text not null default '';

alter table public.movies
  add column if not exists recommended boolean not null default false;

-- Supabase кэширует схему. Сбрасываем кэш, чтобы новые поля сразу стали
-- доступны REST API (иначе PATCH вернёт «column does not exist»).
notify pgrst, 'reload schema';
