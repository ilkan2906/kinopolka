-- Точечное обновление доступа к чужим листам.
-- Вставьте целиком в Supabase → SQL Editor → Run. Повторный запуск безопасен.

-- 1. Видимость листа: чужой лист виден только при выдаче доступа к названию.
create or replace function public.can_see_sheet_index(sheet_owner uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_owner()
    or sheet_owner = auth.uid()
    or exists (
      select 1 from public.sheet_grants g
      where g.sheet_owner_id = sheet_owner
        and g.viewer_id = auth.uid()
        and g.can_index
    );
$$;

-- 2. Видимость тайтлов: только по отдельному разрешению can_view.
create or replace function public.can_view_sheet(sheet_owner uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_owner()
    or sheet_owner = auth.uid()
    or exists (
      select 1 from public.sheet_grants g
      where g.sheet_owner_id = sheet_owner
        and g.viewer_id = auth.uid()
        and g.can_view
    );
$$;

-- 3. Менять права может только главный владелец полки.
drop policy if exists grants_insert on public.sheet_grants;
create policy grants_insert on public.sheet_grants
  for insert to authenticated
  with check (
    public.is_owner()
    and viewer_id <> sheet_owner_id
  );

drop policy if exists grants_update on public.sheet_grants;
create policy grants_update on public.sheet_grants
  for update to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists grants_delete on public.sheet_grants;
create policy grants_delete on public.sheet_grants
  for delete to authenticated
  using (public.is_owner());
