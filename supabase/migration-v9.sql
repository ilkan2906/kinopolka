-- КиноПолка — миграция v9.
-- Выполните этот файл в Supabase → SQL Editor → Run (или примените через
-- Management API). Скрипт безопасно запускать повторно.

-- ---------------------------------------------------------------------------
-- 1. Теги у тайтлов
-- ---------------------------------------------------------------------------

-- Теги храним прямо в тайтле массивом названий. Так карточка показывает их
-- даже до загрузки общего реестра, а фильтрация работает без лишних запросов.
alter table public.movies
  add column if not exists tags text[] not null default '{}';

-- ---------------------------------------------------------------------------
-- 2. Общий реестр тегов
-- ---------------------------------------------------------------------------

-- Реестр общий для всей полки: тег, созданный одним человеком, сразу виден
-- остальным, и они тоже могут поставить его своим тайтлам. source отделяет
-- встроенные теги TMDb от пользовательских.
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  source text not null default 'user'
    check (source in ('tmdb', 'user')),
  tmdb_id integer,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Один и тот же тег не должен дублироваться из-за регистра или лишних пробелов.
create unique index if not exists tags_name_key
  on public.tags (lower(name));

-- Ключевое слово TMDb уникально по номеру: повторный импорт не создаёт копию.
create unique index if not exists tags_tmdb_id_key
  on public.tags (tmdb_id)
  where tmdb_id is not null;

alter table public.tags enable row level security;

drop policy if exists tags_read on public.tags;
create policy tags_read on public.tags
  for select to authenticated
  using (true);

-- Пользователь создаёт только свои пользовательские теги. Встроенные теги
-- TMDb добавляются без автора, поэтому их может импортировать любой участник.
drop policy if exists tags_insert on public.tags;
create policy tags_insert on public.tags
  for insert to authenticated
  with check (
    (source = 'user' and created_by = auth.uid())
    or (source = 'tmdb' and created_by is null)
  );

drop policy if exists tags_update on public.tags;
create policy tags_update on public.tags
  for update to authenticated
  using (public.is_owner() or created_by = auth.uid())
  with check (public.is_owner() or created_by = auth.uid());

drop policy if exists tags_delete on public.tags;
create policy tags_delete on public.tags
  for delete to authenticated
  using (public.is_owner() or created_by = auth.uid());

-- ---------------------------------------------------------------------------
-- 3. Популярные встроенные теги
-- ---------------------------------------------------------------------------

-- Стартовый набор: частые темы и ключевые слова TMDb на русском. Полный
-- список по конкретному фильму подтягивается в карточке кнопкой импорта.
insert into public.tags (name, source)
select name, 'tmdb'
from unnest(array[
  'основано на реальных событиях',
  'основано на книге',
  'экранизация',
  'антиутопия',
  'постапокалипсис',
  'супергерои',
  'магия',
  'месть',
  'ограбление',
  'погоня',
  'выживание',
  'дружба',
  'любовь',
  'семья',
  'школа',
  'университет',
  'путешествие во времени',
  'параллельный мир',
  'инопланетяне',
  'искусственный интеллект',
  'роботы',
  'космос',
  'будущее',
  'средневековье',
  'Вторая мировая война',
  'холодная война',
  'политика',
  'журналистика',
  'полиция',
  'расследование',
  'серийный убийца',
  'маньяк',
  'психология',
  'психиатрия',
  'амнезия',
  'двойник',
  'гонки',
  'спорт',
  'музыка',
  'танцы',
  'театр',
  'кино',
  'писатель',
  'художник',
  'фотография',
  'кулинария',
  'ресторан',
  'новый год',
  'рождество',
  'хэллоуин',
  'вампиры',
  'зомби',
  'призраки',
  'демоны',
  'экзорцизм',
  'проклятие',
  'монстры',
  'драконы',
  'эльфы',
  'пираты',
  'рыцари',
  'самураи',
  'ниндзя',
  'кунг-фу',
  'киберпанк',
  'стимпанк',
  'нуар',
  'детектив',
  'триллер',
  'хоррор',
  'пародия',
  'мюзикл',
  'мелодрама',
  'роуд-муви',
  'взросление',
  'антигерой',
  'суд',
  'тюрьма',
  'армия',
  'флот',
  'авиация',
  'катастрофа',
  'стихийное бедствие',
  'пожар',
  'эпидемия',
  'вирус',
  'похищение',
  'заложники',
  'терроризм',
  'шпионаж',
  'мафия',
  'гангстеры',
  'наркотики',
  'азартные игры',
  'богатство',
  'бедность',
  'мечта',
  'карьера',
  'офис',
  'корпорация',
  'деревня',
  'провинция',
  'большой город',
  'исторический',
  'биография',
  'альтернативная история',
  'мифология',
  'религия',
  'ремейк',
  'сиквел',
  'франшиза',
  'аниме',
  'манга',
  'дорама'
]) as name
on conflict do nothing;
