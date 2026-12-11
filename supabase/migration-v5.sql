-- КиноПолка — миграция v5.
-- Выполните этот файл в Supabase → SQL Editor → Run (или примените через
-- Management API). Скрипт безопасно запускать повторно.

-- ---------------------------------------------------------------------------
-- 1. Логин и профиль
-- ---------------------------------------------------------------------------

-- Вход по логину: почту по логину находит отдельная функция, потому что
-- Supabase Auth умеет входить только по email.
alter table public.profiles
  add column if not exists username text;

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username))
  where username is not null;

create or replace function public.email_by_username(p_username text)
returns text
language sql stable security definer
set search_path = public
as $$
  select email
    from public.profiles
   where lower(username) = lower(trim(p_username))
   limit 1;
$$;

revoke all on function public.email_by_username(text) from public;
grant execute on function public.email_by_username(text) to anon, authenticated;

-- Проверка занятости логина ещё до регистрации.
create or replace function public.username_available(p_username text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.profiles
     where lower(username) = lower(trim(p_username))
  );
$$;

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Регистрация сохраняет логин из метаданных. Если логин уже заняли между
-- проверкой и регистрацией, добавляем короткий хвост, чтобы пользователь
-- не остался без профиля.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_invite public.invites%rowtype;
  v_has_owner boolean;
  v_name text;
  v_username text;
  v_role text;
  v_code text;
begin
  v_code := nullif(new.raw_user_meta_data->>'invite_code', '');
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    split_part(new.email, '@', 1),
    'Новый друг'
  );
  v_username := nullif(
    lower(trim(new.raw_user_meta_data->>'username')),
    ''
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

  begin
    insert into public.profiles (id, name, initials, color, role, email, username)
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
      coalesce(new.email, ''),
      v_username
    )
    on conflict (id) do nothing;
  exception
    when unique_violation then
      insert into public.profiles (id, name, initials, color, role, email, username)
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
        coalesce(new.email, ''),
        v_username || '-' || left(replace(new.id::text, '-', ''), 4)
      )
      on conflict (id) do nothing;
  end;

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

-- ---------------------------------------------------------------------------
-- 2. Трейлер и «только в списке»
-- ---------------------------------------------------------------------------

-- Трейлер храним ключом YouTube, а не целой ссылкой: так его удобно
-- встраивать на сайте и менять при необходимости.
alter table public.movies
  add column if not exists trailer_key text;

-- Тайтл, добавленный участником в чужой совместный список, живёт только
-- в этом списке и не попадает в его личный лист.
alter table public.movies
  add column if not exists list_only boolean not null default false;

-- ---------------------------------------------------------------------------
-- 3. Ссылка-приглашение в список
-- ---------------------------------------------------------------------------

alter table public.lists
  add column if not exists share_token text;

create unique index if not exists lists_share_token_idx
  on public.lists (share_token)
  where share_token is not null;

-- Владелец списка получает постоянную ссылку. Повторный вызов возвращает
-- тот же токен, чтобы ссылка не менялась.
create or replace function public.ensure_list_share_token(p_list_id text)
returns text
language plpgsql security definer
set search_path = public
as $$
declare
  v_token text;
begin
  if auth.uid() is null then
    raise exception 'Сначала войдите в аккаунт';
  end if;
  if not public.can_manage_list(p_list_id) then
    raise exception 'Ссылку создаёт владелец списка';
  end if;

  select share_token into v_token
    from public.lists
   where id = p_list_id
   for update;

  if v_token is null then
    v_token := replace(gen_random_uuid()::text, '-', '');
  end if;

  update public.lists
     set share_token = v_token,
         shared = true
   where id = p_list_id;

  return v_token;
end;
$$;

revoke all on function public.ensure_list_share_token(text) from public;
grant execute on function public.ensure_list_share_token(text) to authenticated;

-- Название списка по ссылке — можно показать ещё до входа.
create or replace function public.list_by_share_token(p_token text)
returns table (id text, title text)
language sql stable security definer
set search_path = public
as $$
  select l.id, l.title
    from public.lists l
   where l.share_token = trim(p_token)
   limit 1;
$$;

revoke all on function public.list_by_share_token(text) from public;
grant execute on function public.list_by_share_token(text) to anon, authenticated;

-- Вступление по ссылке: человек сразу получает доступ и право добавлять
-- свои тайтлы. Повторный переход ничего не ломает.
create or replace function public.join_list_by_token(p_token text)
returns text
language plpgsql security definer
set search_path = public
as $$
declare
  v_list public.lists%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Сначала войдите в аккаунт';
  end if;

  select * into v_list
    from public.lists
   where share_token = trim(p_token);

  if not found then
    return null;
  end if;

  if v_list.owner_id = auth.uid() then
    return v_list.id;
  end if;

  insert into public.list_members (list_id, user_id, can_edit)
  values (v_list.id, auth.uid(), true)
  on conflict (list_id, user_id) do update
    set can_edit = true;

  -- Человек пришёл по ссылке-приглашению: открываем ему полку как редактору,
  -- чтобы он видел свой лист и этот список и мог добавлять тайтлы. Роли
  -- reader/editor, выданные вручную, не меняем.
  perform set_config('app.allow_role_change', 'on', true);
  update public.profiles
     set role = 'editor'
   where id = auth.uid()
     and role = 'none';

  return v_list.id;
end;
$$;

revoke all on function public.join_list_by_token(text) from public;
grant execute on function public.join_list_by_token(text) to authenticated;

-- Участник списка должен видеть тайтлы, которые другие положили в этот
-- список, даже если у него нет доступа к чужому листу целиком.
drop policy if exists movies_read on public.movies;
create policy movies_read on public.movies
  for select to authenticated
  using (
    public.can_view_sheet(owner_id)
    or exists (
      select 1
        from public.list_members m
       where m.user_id = auth.uid()
         and m.list_id = any (movies.list_ids)
    )
    or exists (
      select 1
        from public.lists l
       where l.owner_id = auth.uid()
         and l.id = any (movies.list_ids)
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Чёрный список TMDb
-- ---------------------------------------------------------------------------

-- Новые и ещё не вышедшие части коллекций («Вышка 3» и подобное) можно
-- скрыть, чтобы «Обновить из TMDb» не предлагал их снова.
create table if not exists public.tmdb_blacklist (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  tmdb_id bigint not null,
  kind text not null default 'movie' check (kind in ('movie', 'tv')),
  title text not null default '',
  created_at timestamptz not null default now(),
  unique (owner_id, tmdb_id, kind)
);

alter table public.tmdb_blacklist enable row level security;

drop policy if exists tmdb_blacklist_read on public.tmdb_blacklist;
create policy tmdb_blacklist_read on public.tmdb_blacklist
  for select to authenticated
  using (owner_id = auth.uid() or public.is_owner());

drop policy if exists tmdb_blacklist_insert on public.tmdb_blacklist;
create policy tmdb_blacklist_insert on public.tmdb_blacklist
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists tmdb_blacklist_delete on public.tmdb_blacklist;
create policy tmdb_blacklist_delete on public.tmdb_blacklist
  for delete to authenticated
  using (owner_id = auth.uid() or public.is_owner());
