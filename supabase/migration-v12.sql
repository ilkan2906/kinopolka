-- КиноПолка — миграция v12.
-- Закрывает почту участников от чужих глаз и ускоряет догрузку изменений.
-- Вставьте целиком в Supabase → SQL Editor → Run. Повторный запуск безопасен.
--
-- Приложение к этой миграции уже готово: оно читает профили по списку колонок
-- без email, а свою почту берёт из сессии Supabase. Поэтому порядок не важен —
-- можно применить миграцию до или после выкладки новой версии сайта.

-- ---------------------------------------------------------------------------
-- 1. Почта больше не читается из таблицы профилей
-- ---------------------------------------------------------------------------
-- Обычный запрет на уровне строк тут не поможет: колонка видна всем, кому
-- разрешено читать профили. Поэтому отзываем табличное право SELECT и выдаём
-- его заново только на «публичные» колонки.

revoke select on public.profiles from anon, authenticated;

grant select (
  id,
  name,
  initials,
  color,
  role,
  username,
  created_at,
  updated_at
) on public.profiles to authenticated;

-- Свою почту пользователь по-прежнему видит: она приходит из сессии Auth.
-- Служебные функции (email_by_username, change_user_email, ensure_profile,
-- sync_profile_email) работают от владельца схемы, поэтому их это не ломает.

-- Главный владелец полки видит почту всех участников — как и раньше. Колоночные
-- права не умеют различать строки, поэтому адреса ему отдаёт отдельная функция:
-- она возвращает данные только тому, у кого роль owner.

create or replace function public.member_emails()
returns table (id uuid, email text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, coalesce(p.email, '')
    from public.profiles p
   where public.is_owner();
$$;

revoke all on function public.member_emails() from public;
grant execute on function public.member_emails() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Индексы под догрузку изменений
-- ---------------------------------------------------------------------------
-- Приложение больше не перезагружает всю базу после каждой правки: оно
-- спрашивает «что изменилось с прошлого раза» по updated_at и at.

create index if not exists movies_updated_at_idx
  on public.movies (updated_at);

create index if not exists history_at_idx
  on public.history (at desc);

-- ---------------------------------------------------------------------------
-- 3. updated_at ставит сервер, а не браузер
-- ---------------------------------------------------------------------------
-- Раньше время правки приходило из браузера. Если часы на телефоне убежали
-- вперёд или отстали, догрузка «что новее прошлого раза» пропускала бы
-- изменения. Теперь время всегда серверное.

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists movies_touch_updated_at on public.movies;
create trigger movies_touch_updated_at
  before update on public.movies
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Сброс кэша схемы PostgREST, чтобы новые права применились сразу
-- ---------------------------------------------------------------------------

notify pgrst, 'reload schema';
