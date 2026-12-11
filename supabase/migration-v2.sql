-- КиноПолка — миграция v2 (все новые поля разом).
-- Выполните этот файл в Supabase → SQL Editor → Run.
-- Скрипт безопасно запускать повторно: существующие столбцы не пересоздаются.

-- 1. Режиссёры, актёры, возрастной рейтинг и отметка «Рекомендую».
alter table public.movies
  add column if not exists directors text[] not null default '{}';

alter table public.movies
  add column if not exists actors text[] not null default '{}';

alter table public.movies
  add column if not exists age_rating text not null default '';

alter table public.movies
  add column if not exists recommended boolean not null default false;

-- 2. Третий, независимый уровень приватности: скрыть человека целиком.
--    При hidden = true лист и тайтлы автоматически закрыты (can_index и
--    can_view выставляются в false самим приложением).
alter table public.sheet_grants
  add column if not exists hidden boolean not null default false;

-- Приложение пишет hidden вместе с правами. Старые строки остаются видимыми.
update public.sheet_grants
  set hidden = false
  where hidden is null;

-- Supabase кэширует схему. Сбрасываем кэш, чтобы новые поля сразу стали
-- доступны REST API (иначе PATCH вернёт «column does not exist»).
notify pgrst, 'reload schema';
