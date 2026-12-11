-- КиноПолка — схема Supabase
-- Вставьте весь файл в SQL Editor проекта и нажмите Run.
-- Скрипт можно запускать повторно.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Таблицы
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  initials text not null default '',
  color text not null default '#e8b45a',
  email text not null default '',
  role text not null default 'none'
    check (role in ('owner', 'editor', 'reader', 'none')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sheet_grants (
  sheet_owner_id uuid not null references public.profiles(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  can_index boolean not null default false,
  can_view boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (sheet_owner_id, viewer_id),
  check (viewer_id <> sheet_owner_id),
  check (not can_view or can_index)
);

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default encode(gen_random_bytes(6), 'hex'),
  role text not null check (role in ('editor', 'reader')),
  created_by uuid not null references public.profiles(id) on delete cascade,
  sheet_owner_id uuid not null references public.profiles(id) on delete cascade,
  note text not null default '',
  used_by uuid references public.profiles(id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.movies (
  id text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  tmdb_id bigint,
  title text not null,
  original_title text not null default '',
  type text not null default 'movie',
  status text not null default 'want'
    check (status in (
      'watched', 'watched_continue', 'rewatch', 'watching',
      'want', 'postponed', 'dropped'
    )),
  year integer not null default 0 check (year >= 0),
  genres text[] not null default '{}',
  country text not null default '',
  companies text[] not null default '{}',
  description text not null default '',
  poster_url text not null default '',
  directors text[] not null default '{}',
  actors text[] not null default '{}',
  cast_members jsonb not null default '[]'::jsonb,
  age_rating text not null default '',
  recommended boolean not null default false,
  duration_min integer,
  seasons_total integer,
  season_current integer not null default 1,
  episodes_total integer,
  episode_duration_min integer,
  episode_current integer not null default 0,
  rating integer check (rating is null or (rating between 1 and 10)),
  comment text not null default '',
  start_date date,
  end_date date,
  collection text not null default '',
  list_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid not null references public.profiles(id) on delete cascade
);

create index if not exists movies_owner_idx on public.movies(owner_id);

create unique index if not exists movies_owner_tmdb_idx
  on public.movies (owner_id, tmdb_id)
  where tmdb_id is not null;

create table if not exists public.lists (
  id text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null default '',
  color text not null default '#e8b45a',
  emoji text not null default '',
  kind text not null default 'personal'
    check (kind in ('personal', 'shared')),
  created_at timestamptz not null default now()
);

create index if not exists lists_owner_idx on public.lists(owner_id);

create table if not exists public.list_members (
  list_id text not null references public.lists(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  can_edit boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);

create table if not exists public.history (
  id text primary key,
  movie_id text not null references public.movies(id) on delete cascade,
  field text not null,
  old_value jsonb,
  new_value jsonb,
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);

create index if not exists history_movie_idx on public.history(movie_id);

create table if not exists public.custom_types (
  id text primary key,
  label text not null,
  episodic boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create unique index if not exists custom_types_creator_label_idx
  on public.custom_types (created_by, lower(label));

-- ---------------------------------------------------------------------------
-- Функции проверки прав
-- ---------------------------------------------------------------------------

create or replace function public.current_role()
returns text
language sql stable security definer
set search_path = public
as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'none');
$$;

create or replace function public.is_owner()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(
    (select role = 'owner' from public.profiles where id = auth.uid()),
    false
  );
$$;

create or replace function public.can_see_sheet_index(sheet_owner uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  -- Чужой лист виден, только если главный владелец выдал доступ хотя бы
  -- к названию листа. Иначе скрыт сам факт существования листа.
  select public.is_owner()
    or sheet_owner = auth.uid()
    or exists (
      select 1 from public.sheet_grants g
      where g.sheet_owner_id = sheet_owner
        and g.viewer_id = auth.uid()
        and g.can_index
    );
$$;

create or replace function public.can_view_sheet(sheet_owner uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  -- Тайтлы чужого листа видны только по отдельному разрешению can_view.
  select public.is_owner()
    or sheet_owner = auth.uid()
    or exists (
      select 1 from public.sheet_grants g
      where g.sheet_owner_id = sheet_owner
        and g.viewer_id = auth.uid()
        and g.can_view
    );
$$;

create or replace function public.can_edit_sheet(sheet_owner uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_owner()
    or (auth.uid() = sheet_owner and public.current_role() = 'editor');
$$;

create or replace function public.can_view_list(target_list text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.lists l
    where l.id = target_list
      and (
        l.owner_id = auth.uid()
        or public.is_owner()
        or exists (
          select 1 from public.list_members m
          where m.list_id = l.id and m.user_id = auth.uid()
        )
      )
  );
$$;

create or replace function public.can_manage_list(target_list text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.lists l
    where l.id = target_list
      and (l.owner_id = auth.uid() or public.is_owner())
  );
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.sheet_grants enable row level security;
alter table public.invites enable row level security;
alter table public.movies enable row level security;
alter table public.lists enable row level security;
alter table public.list_members enable row level security;
alter table public.history enable row level security;
alter table public.custom_types enable row level security;

-- profiles
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles
  for select to authenticated using (true);

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_owner())
  with check (id = auth.uid() or public.is_owner());

-- Удалять участников может только главный владелец. Свой профиль и профиль
-- владельца удалить нельзя.
drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles
  for delete to authenticated
  using (
    public.is_owner()
    and id <> auth.uid()
    and role <> 'owner'
  );

-- sheet_grants
drop policy if exists grants_read on public.sheet_grants;
create policy grants_read on public.sheet_grants
  for select to authenticated
  using (
    sheet_owner_id = auth.uid()
    or viewer_id = auth.uid()
    or public.is_owner()
  );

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

-- invites
drop policy if exists invites_read on public.invites;
create policy invites_read on public.invites
  for select to authenticated
  using (
    created_by = auth.uid()
    or sheet_owner_id = auth.uid()
    or public.is_owner()
  );

drop policy if exists invites_insert on public.invites;
create policy invites_insert on public.invites
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_owner()
  );

drop policy if exists invites_delete on public.invites;
create policy invites_delete on public.invites
  for delete to authenticated
  using (
    (created_by = auth.uid() or public.is_owner())
    and used_by is null
  );

-- movies
drop policy if exists movies_read on public.movies;
create policy movies_read on public.movies
  for select to authenticated
  using (public.can_view_sheet(owner_id));

drop policy if exists movies_insert on public.movies;
create policy movies_insert on public.movies
  for insert to authenticated
  with check (public.can_edit_sheet(owner_id) and updated_by = auth.uid());

drop policy if exists movies_update on public.movies;
create policy movies_update on public.movies
  for update to authenticated
  using (public.can_edit_sheet(owner_id))
  with check (public.can_edit_sheet(owner_id));

drop policy if exists movies_delete on public.movies;
create policy movies_delete on public.movies
  for delete to authenticated
  using (public.can_edit_sheet(owner_id));

-- lists
drop policy if exists lists_read on public.lists;
create policy lists_read on public.lists
  for select to authenticated
  using (
    owner_id = auth.uid()
    or public.is_owner()
    or exists (
      select 1 from public.list_members m
      where m.list_id = id and m.user_id = auth.uid()
    )
  );

drop policy if exists lists_insert on public.lists;
create policy lists_insert on public.lists
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and public.current_role() in ('owner', 'editor')
  );

drop policy if exists lists_update on public.lists;
create policy lists_update on public.lists
  for update to authenticated
  using (public.can_manage_list(id))
  with check (public.can_manage_list(id));

drop policy if exists lists_delete on public.lists;
create policy lists_delete on public.lists
  for delete to authenticated
  using (public.can_manage_list(id));

-- list_members
drop policy if exists list_members_read on public.list_members;
create policy list_members_read on public.list_members
  for select to authenticated
  using (public.can_view_list(list_id));

drop policy if exists list_members_insert on public.list_members;
create policy list_members_insert on public.list_members
  for insert to authenticated
  with check (public.can_manage_list(list_id));

drop policy if exists list_members_delete on public.list_members;
create policy list_members_delete on public.list_members
  for delete to authenticated
  using (public.can_manage_list(list_id));

drop policy if exists list_members_update on public.list_members;
create policy list_members_update on public.list_members
  for update to authenticated
  using (public.can_manage_list(list_id))
  with check (public.can_manage_list(list_id));

-- history
drop policy if exists history_read on public.history;
create policy history_read on public.history
  for select to authenticated
  using (
    exists (
      select 1 from public.movies m
      where m.id = movie_id and public.can_view_sheet(m.owner_id)
    )
  );

drop policy if exists history_insert on public.history;
create policy history_insert on public.history
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.movies m
      where m.id = movie_id and public.can_edit_sheet(m.owner_id)
    )
  );

-- custom_types
drop policy if exists custom_types_read on public.custom_types;
create policy custom_types_read on public.custom_types
  for select to authenticated using (true);

drop policy if exists custom_types_insert on public.custom_types;
create policy custom_types_insert on public.custom_types
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.current_role() in ('owner', 'editor')
  );

drop policy if exists custom_types_update on public.custom_types;
create policy custom_types_update on public.custom_types
  for update to authenticated
  using (created_by = auth.uid() or public.is_owner())
  with check (created_by = auth.uid() or public.is_owner());

drop policy if exists custom_types_delete on public.custom_types;
create policy custom_types_delete on public.custom_types
  for delete to authenticated
  using (created_by = auth.uid() or public.is_owner());

-- ---------------------------------------------------------------------------
-- Триггеры
-- ---------------------------------------------------------------------------

-- Новый пользователь: первый становится владельцем, остальные — по инвайту.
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
  on conflict (id) do nothing;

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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Почта изменилась — обновляем профиль.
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

-- Защита профиля от самостоятельного повышения роли.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.id <> old.id then
    new.id := old.id;
  end if;
  if new.role <> old.role
     and coalesce(current_setting('app.allow_role_change', true), 'off') <> 'on'
     and not public.is_owner() then
    new.role := old.role;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- Удалили список — убираем его id из тайтлов.
create or replace function public.cleanup_list_ids()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  update public.movies
    set list_ids = array_remove(list_ids, old.id)
    where old.id = any(list_ids);
  return old;
end;
$$;

drop trigger if exists cleanup_list_ids on public.lists;
create trigger cleanup_list_ids
  after delete on public.lists
  for each row execute function public.cleanup_list_ids();

-- Удалили свой тип — тайтлы с ним становятся обычным фильмом.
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

drop trigger if exists reassign_deleted_type on public.custom_types;
create trigger reassign_deleted_type
  after delete on public.custom_types
  for each row execute function public.reassign_deleted_type();

-- ---------------------------------------------------------------------------
-- Страховка: создать профиль, если триггер не сработал
-- ---------------------------------------------------------------------------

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

  select coalesce(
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

-- Если владельца ещё нет (например, профиль создался неправильно),
-- первый вошедший может забрать роль владельца.
create or replace function public.claim_ownership()
returns boolean
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return false;
  end if;

  if exists (select 1 from public.profiles where role = 'owner') then
    return false;
  end if;

  perform set_config('app.allow_role_change', 'on', true);
  update public.profiles set role = 'owner' where id = v_uid;
  return found;
end;
$$;

grant execute on function public.claim_ownership() to authenticated;

-- ---------------------------------------------------------------------------
-- Активация кода приглашения для уже созданного аккаунта
-- ---------------------------------------------------------------------------

create or replace function public.redeem_invite(p_code text)
returns boolean
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.invites%rowtype;
  v_role text;
begin
  if v_uid is null then
    return false;
  end if;

  select role into v_role from public.profiles where id = v_uid;
  if v_role is distinct from 'none' then
    return false;
  end if;

  select * into v_invite
    from public.invites
    where code = p_code and used_by is null
    for update;
  if not found then
    return false;
  end if;

  update public.invites
    set used_by = v_uid, used_at = now()
    where id = v_invite.id;

  perform set_config('app.allow_role_change', 'on', true);
  update public.profiles set role = v_invite.role where id = v_uid;

  insert into public.sheet_grants
    (sheet_owner_id, viewer_id, can_index, can_view)
  values (v_invite.sheet_owner_id, v_uid, true, true)
  on conflict (sheet_owner_id, viewer_id) do update
    set can_index = true, can_view = true;

  return true;
end;
$$;

grant execute on function public.redeem_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Удаление участника (только главный владелец)
-- ---------------------------------------------------------------------------

-- Удаляем сам аккаунт входа, а не только профиль: иначе человек сможет снова
-- войти и занять место на полке. Данные профиля, тайтлы, списки и история
-- удаляются каскадом.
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
    return true;
  end if;
  if v_role = 'owner' then
    return false;
  end if;

  update public.invites set used_by = null, used_at = null where used_by = p_id;
  delete from public.list_members where user_id = p_id;
  delete from public.sheet_grants
    where viewer_id = p_id or sheet_owner_id = p_id;

  delete from auth.users where id = p_id;

  if not found then
    delete from public.profiles where id = p_id;
  end if;

  return true;
end;
$$;

grant execute on function public.delete_member(uuid) to authenticated;

-- Удаляет аккаунты с ролью none, зарегистрировавшиеся больше суток назад.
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
-- Права
-- ---------------------------------------------------------------------------

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon;

-- Supabase кэширует схему. Сбрасываем кэш, чтобы новые поля сразу стали
-- доступны REST API.
-- Почта участников: колонка email закрыта для клиентов (см. migration-v12.sql).
-- Эти строки нужны и здесь: повторный запуск schema.sql иначе вернёт право
-- SELECT на всю таблицу, и почту снова сможет прочитать любой участник.
-- Владелец полки видит адреса через функцию member_emails().
revoke select on public.profiles from anon, authenticated;
grant select (
  id, name, initials, color, role, username, created_at, updated_at
) on public.profiles to authenticated;
notify pgrst, 'reload schema';
