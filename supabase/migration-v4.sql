-- КиноПолка — миграция v4.
-- Выполните этот файл в Supabase → SQL Editor → Run.
-- Скрипт безопасно запускать повторно: столбцы создаются только если их ещё
-- нет, функции заменяются целиком.

-- ---------------------------------------------------------------------------
-- 1. Новые поля тайтла
-- ---------------------------------------------------------------------------

-- TMDb различает фильмы и сериалы, а по одному номеру это не понять.
-- Нужно кнопке «Обновить из TMDb».
alter table public.movies
  add column if not exists tmdb_kind text;

do $$
begin
  alter table public.movies
    add constraint movies_tmdb_kind_check
    check (tmdb_kind is null or tmdb_kind in ('movie', 'tv'));
exception
  when duplicate_object then null;
end $$;

-- Хронометраж сериала включается вручную. Пока выключен, серии не считаются.
alter table public.movies
  add column if not exists track_episodes boolean not null default false;

-- Таблица сезонов из TMDb: [{"season":1,"episodes":8}, ...]. По ней видно,
-- сколько серий реально вышло, и нельзя ввести больше.
alter table public.movies
  add column if not exists season_episodes jsonb not null default '[]'::jsonb;

-- Номер официальной коллекции TMDb — по нему подтягиваются новые части
-- («Малефисента», «Брат» и т.п.).
alter table public.movies
  add column if not exists collection_tmdb_id bigint;

-- ---------------------------------------------------------------------------
-- 2. Удаление своего аккаунта
-- ---------------------------------------------------------------------------

-- Пользователь удаляет только себя. Профиль, тайтлы, списки, доступы и
-- приглашения уходят каскадом от auth.users. Чужой аккаунт так удалить нельзя.
create or replace function public.delete_my_account()
returns boolean
language plpgsql security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return false;
  end if;

  -- Ссылки, которые в старой базе могли остаться без каскада.
  update public.invites
    set used_by = null, used_at = null
    where used_by = v_uid;
  delete from public.list_members where user_id = v_uid;
  delete from public.sheet_grants
    where viewer_id = v_uid or sheet_owner_id = v_uid;

  delete from auth.users where id = v_uid;

  -- Если auth-аккаунта уже не было, удаляем хотя бы профиль.
  if not found then
    delete from public.profiles where id = v_uid;
  end if;

  return true;
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Сколько занято памяти в базе
-- ---------------------------------------------------------------------------

-- Возвращает размер базы в байтах и лимит бесплатного тарифа Supabase.
-- Один запрос — одна цифра, без доступа к системным таблицам у клиента.
create or replace function public.db_usage()
returns jsonb
language plpgsql security definer
set search_path = public, pg_catalog
as $$
declare
  v_bytes bigint;
  v_limit bigint := 500 * 1024 * 1024;
begin
  if auth.uid() is null then
    return null;
  end if;

  select pg_database_size(current_database()) into v_bytes;

  return jsonb_build_object(
    'bytes', v_bytes,
    'limitBytes', v_limit,
    'percent', case
      when v_limit > 0 then round((v_bytes::numeric / v_limit) * 100, 1)
      else 0
    end
  );
end;
$$;

revoke all on function public.db_usage() from public;
grant execute on function public.db_usage() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Обновляем кэш схемы Supabase
-- ---------------------------------------------------------------------------

notify pgrst, 'reload schema';
