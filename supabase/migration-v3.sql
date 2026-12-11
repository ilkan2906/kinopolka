-- КиноПолка — миграция v3.
-- Выполните этот файл в Supabase → SQL Editor → Run.
-- Скрипт безопасно запускать повторно: столбцы и индексы создаются только
-- если их ещё нет, функции заменяются целиком.

-- ---------------------------------------------------------------------------
-- 1. Совместные списки
-- ---------------------------------------------------------------------------

-- kind: 'personal' — наполняет только владелец, 'shared' — ещё и редакторы.
alter table public.lists
  add column if not exists kind text not null default 'personal';

-- Ограничение добавляем отдельно: если оно уже есть, повторный запуск
-- не должен падать.
do $$
begin
  alter table public.lists
    add constraint lists_kind_check check (kind in ('personal', 'shared'));
exception
  when duplicate_object then null;
end $$;

-- can_edit: участник совместного списка может добавлять свои тайтлы.
alter table public.list_members
  add column if not exists can_edit boolean not null default false;

-- ---------------------------------------------------------------------------
-- 2. TMDb-идентификатор тайтла и запрет дублей в своём листе
-- ---------------------------------------------------------------------------

alter table public.movies
  add column if not exists tmdb_id bigint;

-- Один и тот же фильм/TMDb-запись нельзя добавить в один и тот же лист
-- дважды. NULL-значения (ручные тайтлы) не ограничиваются.
create unique index if not exists movies_owner_tmdb_idx
  on public.movies (owner_id, tmdb_id)
  where tmdb_id is not null;

-- ---------------------------------------------------------------------------
-- 3. E-mail пользователей в профиле
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists email text not null default '';

-- Заполняем почту у уже существующих профилей из auth.users.
update public.profiles p
  set email = coalesce(u.email, '')
  from auth.users u
  where u.id = p.id
    and coalesce(p.email, '') = '';

-- Новый пользователь: сохраняем почту сразу.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_invite public.invites%rowtype;
  v_has_owner boolean;
  v_name text;
  v_role text;
  v_code text;
begin
  v_code := nullif(new.raw_user_meta_data->>'invite_code', '');
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    split_part(new.email, '@', 1),
    'Новый друг'
  );

  select exists(select 1 from public.profiles where role = 'owner')
    into v_has_owner;
  v_role := case when v_has_owner then 'none' else 'owner' end;

  if v_code is not null then
    select * into v_invite
      from public.invites
      where code = v_code and used_by is null
      for update;
    if found then
      v_role := v_invite.role;
    end if;
  end if;

  insert into public.profiles (id, name, initials, color, role, email)
  values (
    new.id,
    v_name,
    upper(left(v_name, 1)),
    case
      when v_role = 'owner' then '#e8b45a'
      when v_role = 'editor' then '#e36d7a'
      else '#6ea8fe'
    end,
    v_role,
    coalesce(new.email, '')
  )
  on conflict (id) do update
    set email = excluded.email;

  if v_invite.id is not null and v_role <> 'none' then
    update public.invites
      set used_by = new.id, used_at = now()
      where id = v_invite.id;

    insert into public.sheet_grants
      (sheet_owner_id, viewer_id, can_index, can_view)
    values (v_invite.sheet_owner_id, new.id, true, true)
    on conflict (sheet_owner_id, viewer_id) do update
      set can_index = true, can_view = true;
  end if;

  return new;
end;
$$;

-- Почту могли изменить после регистрации — держим профиль в актуальном виде.
create or replace function public.sync_profile_email()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  update public.profiles
    set email = coalesce(new.email, '')
    where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row execute function public.sync_profile_email();

-- ensure_profile тоже сохраняет почту, если триггер когда-то не сработал.
create or replace function public.ensure_profile()
returns public.profiles
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_has_owner boolean;
  v_name text;
  v_email text;
  v_row public.profiles;
begin
  if v_uid is null then
    return null;
  end if;

  select * into v_row from public.profiles where id = v_uid;
  if found then
    return v_row;
  end if;

  select exists(select 1 from public.profiles where role = 'owner')
    into v_has_owner;

  select
      coalesce(
        nullif(trim(raw_user_meta_data->>'name'), ''),
        nullif(split_part(email, '@', 1), ''),
        'Новый друг'
      ),
      coalesce(email, '')
    into v_name, v_email
    from auth.users
    where id = v_uid;

  v_name := coalesce(v_name, 'Новый друг');

  insert into public.profiles (id, name, initials, color, role, email)
  values (
    v_uid,
    v_name,
    upper(left(v_name, 1)),
    case when v_has_owner then '#6ea8fe' else '#e8b45a' end,
    case when v_has_owner then 'none' else 'owner' end,
    coalesce(v_email, '')
  )
  on conflict (id) do nothing
  returning * into v_row;

  if v_row.id is null then
    select * into v_row from public.profiles where id = v_uid;
  end if;

  return v_row;
end;
$$;

grant execute on function public.ensure_profile() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Свои типы: одинаковые названия у разных людей допустимы
-- ---------------------------------------------------------------------------

drop index if exists public.custom_types_label_idx;

create unique index if not exists custom_types_creator_label_idx
  on public.custom_types (created_by, lower(label));

-- При удалении типа тайтлы становятся обычным фильмом, а не «Другое».
create or replace function public.reassign_deleted_type()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  update public.movies set type = 'movie' where type = old.id;
  return old;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Доступ: владелец страницы сам настраивает, кто её видит
-- ---------------------------------------------------------------------------

drop policy if exists grants_insert on public.sheet_grants;
create policy grants_insert on public.sheet_grants
  for insert to authenticated
  with check (
    (public.is_owner() or sheet_owner_id = auth.uid())
    and viewer_id <> sheet_owner_id
    and viewer_id <> auth.uid()
  );

drop policy if exists grants_update on public.sheet_grants;
create policy grants_update on public.sheet_grants
  for update to authenticated
  using (public.is_owner() or sheet_owner_id = auth.uid())
  with check (
    (public.is_owner() or sheet_owner_id = auth.uid())
    and viewer_id <> sheet_owner_id
    and viewer_id <> auth.uid()
  );

drop policy if exists grants_delete on public.sheet_grants;
create policy grants_delete on public.sheet_grants
  for delete to authenticated
  using (public.is_owner() or sheet_owner_id = auth.uid());

-- Участники списка: владелец списка может менять can_edit.
drop policy if exists list_members_update on public.list_members;
create policy list_members_update on public.list_members
  for update to authenticated
  using (public.can_manage_list(list_id))
  with check (public.can_manage_list(list_id));

-- ---------------------------------------------------------------------------
-- 6. Удаление участника без ошибок
-- ---------------------------------------------------------------------------

create or replace function public.delete_member(p_id uuid)
returns boolean
language plpgsql security definer
set search_path = public, auth
as $$
declare
  v_role text;
begin
  if not public.is_owner() then
    return false;
  end if;
  if p_id = auth.uid() then
    return false;
  end if;

  select role into v_role from public.profiles where id = p_id;
  if v_role is null then
    -- Профиля уже нет — считаем аккаунт удалённым.
    return true;
  end if;
  if v_role = 'owner' then
    return false;
  end if;

  -- Убираем ссылки, которые могут помешать удалению (на случай, если
  -- каскады в старой базе настроены иначе).
  update public.invites set used_by = null, used_at = null where used_by = p_id;
  delete from public.list_members where user_id = p_id;
  delete from public.sheet_grants
    where viewer_id = p_id or sheet_owner_id = p_id;

  -- Удаляем сам аккаунт входа: профиль, тайтлы и списки уйдут каскадом.
  delete from auth.users where id = p_id;

  -- Если auth-аккаунта уже не было, удаляем хотя бы профиль.
  if not found then
    delete from public.profiles where id = p_id;
  end if;

  return true;
end;
$$;

grant execute on function public.delete_member(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Удаление аккаунтов, которые так и не получили доступ
-- ---------------------------------------------------------------------------

-- Убирает пользователей с ролью none, зарегистрировавшихся больше суток
-- назад. Вызывается кнопкой «Удалить непринятые» в окне «Люди и приглашения».
create or replace function public.cleanup_pending_users()
returns integer
language plpgsql security definer
set search_path = public, auth
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  if not public.is_owner() then
    return 0;
  end if;

  for v_id in
    select id
      from public.profiles
      where role = 'none'
        and created_at < now() - interval '1 day'
  loop
    delete from auth.users where id = v_id;
    if not found then
      delete from public.profiles where id = v_id;
    end if;
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

grant execute on function public.cleanup_pending_users() to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Обновляем кэш схемы Supabase
-- ---------------------------------------------------------------------------

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Необязательно: автоматический запуск раз в сутки средствами PostgreSQL.
-- По умолчанию закомментировано — удаление аккаунтов лучше запускать вручную
-- кнопкой «Удалить непринятые» или включить это осознанно.
-- ---------------------------------------------------------------------------
-- create extension if not exists pg_cron;
-- select cron.schedule(
--   'kinopolka-cleanup-pending',
--   '15 4 * * *',
--   $$select public.cleanup_pending_users();$$
-- );

