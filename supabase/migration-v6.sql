-- КиноПолка — миграция v6.
-- Выполните этот файл в Supabase → SQL Editor → Run (или примените через
-- Management API). Скрипт безопасно запускать повторно.

-- ---------------------------------------------------------------------------
-- 1. Ссылка-приглашение в список: исправляем колонку shared
-- ---------------------------------------------------------------------------

-- В таблице lists нет и не должно быть колонки shared: совместность хранится
-- в kind ('personal' | 'shared'). Из-за старой версии функции ссылка падала с
-- ошибкой «column "shared" of relation "lists" does not exist».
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

  -- Список со ссылкой становится совместным: приглашённый сможет добавлять
  -- в него свои тайтлы.
  update public.lists
     set share_token = v_token,
         kind = 'shared'
   where id = p_list_id;

  return v_token;
end;
$$;

revoke all on function public.ensure_list_share_token(text) from public;
grant execute on function public.ensure_list_share_token(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Заявки на доступ к списку
-- ---------------------------------------------------------------------------

-- Незарегистрированный (или ещё не одобренный) человек по ссылке не получает
-- доступ сразу: сначала заявку видит главный владелец полки. После одобрения
-- человек видит свой лист и этот совместный список, но не чужие листы.
create table if not exists public.list_join_requests (
  id uuid primary key default gen_random_uuid(),
  list_id text not null references public.lists(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles(id) on delete set null,
  unique (list_id, user_id)
);

create index if not exists list_join_requests_user_idx
  on public.list_join_requests (user_id, status);

alter table public.list_join_requests enable row level security;

drop policy if exists list_join_requests_read on public.list_join_requests;
create policy list_join_requests_read on public.list_join_requests
  for select to authenticated
  using (user_id = auth.uid() or public.is_owner());

drop policy if exists list_join_requests_delete on public.list_join_requests;
create policy list_join_requests_delete on public.list_join_requests
  for delete to authenticated
  using (user_id = auth.uid() or public.is_owner());

drop policy if exists list_join_requests_update on public.list_join_requests;
create policy list_join_requests_update on public.list_join_requests
  for update to authenticated
  using (public.is_owner())
  with check (public.is_owner());

-- ---------------------------------------------------------------------------
-- 3. Вступление по ссылке
-- ---------------------------------------------------------------------------

-- Возвращает id списка, если доступ уже есть, строку 'pending', если заявка
-- ждёт одобрения владельца, и null, если ссылка не найдена.
create or replace function public.join_list_by_token(p_token text)
returns text
language plpgsql security definer
set search_path = public
as $$
declare
  v_list public.lists%rowtype;
  v_role text;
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

  select role into v_role
    from public.profiles
   where id = auth.uid();

  -- Ещё не одобренный человек сначала отправляет заявку. Роль не меняем:
  -- доступ выдаёт главный владелец полки.
  if v_role is null or v_role = 'none' then
    insert into public.list_join_requests (list_id, user_id)
    values (v_list.id, auth.uid())
    on conflict (list_id, user_id) do update
      set status = 'pending',
          decided_at = null,
          decided_by = null
      where public.list_join_requests.status = 'declined';
    return 'pending';
  end if;

  -- Уже одобренный пользователь вступает сразу. Читателю даём просмотр,
  -- редактору — право добавлять свои тайтлы.
  insert into public.list_members (list_id, user_id, can_edit)
  values (v_list.id, auth.uid(), v_role <> 'reader')
  on conflict (list_id, user_id) do update
    set can_edit = public.list_members.can_edit or excluded.can_edit;

  return v_list.id;
end;
$$;

revoke all on function public.join_list_by_token(text) from public;
grant execute on function public.join_list_by_token(text) to authenticated;

-- Одобрение заявок. Вызывается после выдачи роли в окне «Люди и роли».
create or replace function public.approve_list_join_requests(
  p_user_id uuid,
  p_can_edit boolean default true
)
returns integer
language plpgsql security definer
set search_path = public
as $$
declare
  v_count integer := 0;
begin
  if not public.is_owner() then
    raise exception 'Заявки одобряет главный владелец полки';
  end if;

  insert into public.list_members (list_id, user_id, can_edit)
  select r.list_id, r.user_id, p_can_edit
    from public.list_join_requests r
   where r.user_id = p_user_id
     and r.status = 'pending'
  on conflict (list_id, user_id) do update
    set can_edit = public.list_members.can_edit or excluded.can_edit;

  get diagnostics v_count = row_count;

  update public.list_join_requests
     set status = 'approved',
         decided_at = now(),
         decided_by = auth.uid()
   where user_id = p_user_id
     and status = 'pending';

  return v_count;
end;
$$;

revoke all on function public.approve_list_join_requests(uuid, boolean) from public;
grant execute on function public.approve_list_join_requests(uuid, boolean) to authenticated;

-- Приглашение по коду тоже считается одобрением: сразу открываем те списки,
-- куда человек просился по ссылке.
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

  insert into public.list_members (list_id, user_id, can_edit)
  select r.list_id, r.user_id, (v_invite.role = 'editor')
    from public.list_join_requests r
   where r.user_id = v_uid
     and r.status = 'pending'
  on conflict (list_id, user_id) do update
    set can_edit = public.list_members.can_edit or excluded.can_edit;

  update public.list_join_requests
     set status = 'approved',
         decided_at = now(),
         decided_by = v_uid
   where user_id = v_uid
     and status = 'pending';

  return true;
end;
$$;

revoke all on function public.redeem_invite(text) from public;
grant execute on function public.redeem_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Смена почты
-- ---------------------------------------------------------------------------

-- Свою почту может сменить сам пользователь, чужую — главный владелец полки.
-- Почта меняется и в auth.users (по ней выполняется вход), и в identities,
-- чтобы вход по новой почте работал сразу. profiles.email обновляет уже
-- существующий триггер sync_profile_email.
create or replace function public.change_user_email(
  p_user_id uuid,
  p_email text
)
returns boolean
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(trim(p_email));
  v_target uuid := coalesce(p_user_id, auth.uid());
begin
  if v_uid is null then
    raise exception 'Сначала войдите в аккаунт';
  end if;
  if v_target <> v_uid and not public.is_owner() then
    raise exception 'Менять чужую почту может только владелец полки';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Почта выглядит неправильно';
  end if;
  if exists (
    select 1 from auth.users
     where lower(email) = v_email
       and id <> v_target
  ) then
    raise exception 'Эта почта уже используется другим аккаунтом';
  end if;

  update auth.users
     set email = v_email,
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         email_change_confirm_status = 0,
         updated_at = now(),
         raw_user_meta_data =
           coalesce(raw_user_meta_data, '{}'::jsonb)
           || jsonb_build_object('email', v_email)
   where id = v_target;

  if not found then
    raise exception 'Пользователь не найден';
  end if;

  update auth.identities
     set identity_data =
           coalesce(identity_data, '{}'::jsonb)
           || jsonb_build_object('email', v_email),
         updated_at = now()
   where user_id = v_target
     and provider = 'email';

  return true;
end;
$$;

revoke all on function public.change_user_email(uuid, text) from public;
grant execute on function public.change_user_email(uuid, text) to authenticated;
