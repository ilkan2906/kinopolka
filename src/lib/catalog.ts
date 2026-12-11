import type { MediaType, MovieDraft } from "./types";
import { normalizeTitle } from "./utils";

export type CatalogKind = "movie" | "tv";
export type CatalogGroup =
  | "tops"
  | "new"
  | "collections"
  | "genre"
  | "country"
  | "year";

export interface CatalogListDef {
  key: string;
  group: CatalogGroup;
  title: string;
  description: string;
  emoji: string;
  gradient: string;
  kind: CatalogKind;
  limit: number;
  badge: string;
  params: Record<string, string>;
  // Если подборка строится по ключевому слову, его название ищется в TMDb
  // на сервере: номер ключевого слова нельзя угадывать, он может меняться.
  keywordQuery?: string;
}

export interface CatalogFilterOption {
  id: string;
  label: string;
}

// Всё, что нужно показать на вкладке «Подборки». Список статичный: каталог
// открывается сразу, без десятка запросов к TMDb за обложками.
export const CATALOG_TOPS: CatalogListDef[] = [
  {
    key: "top-movies",
    group: "tops",
    title: "Топ-500 фильмов",
    description:
      "Самые высокие оценки TMDb среди фильмов, у которых достаточно голосов.",
    emoji: "🏆",
    gradient: "linear-gradient(135deg, #4a3512, #120d05)",
    kind: "movie",
    limit: 500,
    badge: "500 фильмов",
    params: {
      sort_by: "vote_average.desc",
      "vote_count.gte": "1000",
    },
  },
  {
    key: "top-series",
    group: "tops",
    title: "Топ-250 сериалов",
    description:
      "Лучшие сериалы по рейтингу TMDb — без мультсериалов и аниме.",
    emoji: "📺",
    gradient: "linear-gradient(135deg, #123447, #061017)",
    kind: "tv",
    limit: 250,
    badge: "250 сериалов",
    params: {
      sort_by: "vote_average.desc",
      "vote_count.gte": "500",
      without_genres: "16",
    },
  },
  {
    key: "top-cartoons",
    group: "tops",
    title: "Топ-250 мультфильмов",
    description:
      "Лучшая анимация для детей и взрослых: полнометражные мультфильмы TMDb.",
    emoji: "🎨",
    gradient: "linear-gradient(135deg, #3b1d42, #120714)",
    kind: "movie",
    limit: 250,
    badge: "250 мультфильмов",
    params: {
      with_genres: "16",
      sort_by: "vote_average.desc",
      "vote_count.gte": "300",
    },
  },
  {
    key: "top-animated-series",
    group: "tops",
    title: "Топ-250 мультсериалов",
    description:
      "Анимационные сериалы со всего мира: от классики до свежих сезонов.",
    emoji: "🧸",
    gradient: "linear-gradient(135deg, #173a2c, #06120d)",
    kind: "tv",
    limit: 250,
    badge: "250 мультсериалов",
    params: {
      with_genres: "16",
      sort_by: "vote_average.desc",
      "vote_count.gte": "200",
    },
  },
  {
    key: "top-anime",
    group: "tops",
    title: "Топ-250 аниме",
    description:
      "Японские аниме-сериалы по рейтингу TMDb — от классики до свежих сезонов.",
    emoji: "🌸",
    gradient: "linear-gradient(135deg, #47213a, #150811)",
    kind: "tv",
    limit: 250,
    badge: "250 аниме",
    params: {
      with_genres: "16",
      with_origin_country: "JP",
      sort_by: "vote_average.desc",
      "vote_count.gte": "100",
    },
  },
  {
    key: "top-dorama",
    group: "tops",
    title: "Топ-250 дорам",
    description:
      "Корейские сериалы с высокими оценками: драмы, романтика и триллеры.",
    emoji: "🇰🇷",
    gradient: "linear-gradient(135deg, #35204a, #0e0817)",
    kind: "tv",
    limit: 250,
    badge: "250 дорам",
    params: {
      with_origin_country: "KR",
      sort_by: "vote_average.desc",
      "vote_count.gte": "100",
    },
  },
];

const today = new Date().toISOString().slice(0, 10);
const inSixMonths = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000)
  .toISOString()
  .slice(0, 10);

export const CATALOG_NEW: CatalogListDef[] = [
  {
    key: "new-movies",
    group: "new",
    title: "Новые фильмы",
    description:
      "Свежие фильмы, которые уже вышли: от широкого проката до цифровых релизов.",
    emoji: "🎬",
    gradient: "linear-gradient(135deg, #442516, #140b06)",
    kind: "movie",
    limit: 200,
    badge: "свежие релизы",
    params: {
      sort_by: "primary_release_date.desc",
      "primary_release_date.lte": today,
      "vote_count.gte": "20",
    },
  },
  {
    key: "new-series",
    group: "new",
    title: "Новые сериалы",
    description:
      "Недавние премьеры сериалов: можно начать смотреть, пока не вышло всё.",
    emoji: "📡",
    gradient: "linear-gradient(135deg, #163047, #071018)",
    kind: "tv",
    limit: 200,
    badge: "новые сезоны",
    params: {
      sort_by: "first_air_date.desc",
      "first_air_date.lte": today,
      "vote_count.gte": "10",
    },
  },
  {
    key: "upcoming",
    group: "new",
    title: "Скоро в кино",
    description:
      "Фильмы с будущей датой выхода — чтобы заранее добавить в «Хочу посмотреть».",
    emoji: "🗓",
    gradient: "linear-gradient(135deg, #3d2a12, #120c05)",
    kind: "movie",
    limit: 100,
    badge: "ожидаемые",
    params: {
      sort_by: "popularity.desc",
      "primary_release_date.gte": today,
      "primary_release_date.lte": inSixMonths,
    },
  },
];

export const CATALOG_COLLECTIONS: CatalogListDef[] = [
  {
    key: "adventure",
    group: "collections",
    title: "Время приключений",
    description:
      "Путешествия, поиски сокровищ и большие дороги — когда хочется движения.",
    emoji: "🧭",
    gradient: "linear-gradient(135deg, #3f2b14, #130d06)",
    kind: "movie",
    limit: 200,
    badge: "приключения",
    params: {
      with_genres: "12",
      sort_by: "popularity.desc",
      "vote_count.gte": "200",
    },
  },
  {
    key: "blockbusters",
    group: "collections",
    title: "Блокбастеры",
    description:
      "Самые кассовые фильмы: эффектные истории, которые собирали полные залы.",
    emoji: "💥",
    gradient: "linear-gradient(135deg, #471b1b, #150707)",
    kind: "movie",
    limit: 200,
    badge: "большое кино",
    params: {
      sort_by: "revenue.desc",
      "vote_count.gte": "500",
    },
  },
  {
    key: "family",
    group: "collections",
    title: "Смотрим всей семьёй",
    description:
      "Добрые фильмы и мультфильмы, которые можно включить вместе с детьми.",
    emoji: "🍿",
    gradient: "linear-gradient(135deg, #402b10, #140d05)",
    kind: "movie",
    limit: 200,
    badge: "для семьи",
    params: {
      with_genres: "10751",
      sort_by: "vote_average.desc",
      "vote_count.gte": "300",
    },
  },
  {
    key: "adaptations",
    group: "collections",
    title: "Лучшие экранизации",
    description:
      "Фильмы по книгам: от школьной классики до больших фэнтези-саг.",
    emoji: "📚",
    gradient: "linear-gradient(135deg, #2c2a45, #0b0a17)",
    kind: "movie",
    limit: 200,
    badge: "по книгам",
    params: {
      with_keywords: "818",
      sort_by: "vote_average.desc",
      "vote_count.gte": "500",
    },
  },
  {
    key: "true-story",
    group: "collections",
    title: "Фильмы по реальным событиям",
    description:
      "Биографии, расследования и истории, которые действительно произошли.",
    emoji: "📰",
    gradient: "linear-gradient(135deg, #24333a, #080f12)",
    kind: "movie",
    limit: 200,
    badge: "реальные истории",
    params: {
      with_keywords: "9672",
      sort_by: "vote_average.desc",
      "vote_count.gte": "300",
    },
  },
  {
    key: "rewatch",
    group: "collections",
    title: "Пересматриваем любимое",
    description:
      "Проверенная классика, которую приятно включить снова — без спешки.",
    emoji: "🔁",
    gradient: "linear-gradient(135deg, #3b2a16, #110c06)",
    kind: "movie",
    limit: 200,
    badge: "классика",
    params: {
      sort_by: "popularity.desc",
      "vote_average.gte": "7.5",
      "vote_count.gte": "1000",
      "primary_release_date.lte": "2015-12-31",
    },
  },
  {
    key: "christmas",
    group: "collections",
    title: "Новогоднее настроение",
    description:
      "Праздничные фильмы, снег, гирлянды и обязательный счастливый финал.",
    emoji: "❄️",
    gradient: "linear-gradient(135deg, #1e3544, #070f14)",
    kind: "movie",
    limit: 200,
    badge: "праздник",
    params: {
      with_keywords: "207317",
      sort_by: "popularity.desc",
      "vote_count.gte": "50",
    },
  },
  {
    key: "short",
    group: "collections",
    title: "Коротко на вечер",
    description:
      "Фильмы до 100 минут: когда хочется кино, а времени не очень много.",
    emoji: "⏱",
    gradient: "linear-gradient(135deg, #2b3440, #090d11)",
    kind: "movie",
    limit: 200,
    badge: "до 100 минут",
    params: {
      "with_runtime.lte": "100",
      sort_by: "vote_average.desc",
      "vote_count.gte": "300",
    },
  },
  {
    key: "space",
    group: "collections",
    title: "Космос и будущее",
    description:
      "Фантастика о других планетах, технологиях и том, что ждёт человечество.",
    emoji: "🚀",
    gradient: "linear-gradient(135deg, #152c47, #050b14)",
    kind: "movie",
    limit: 200,
    badge: "фантастика",
    params: {
      with_genres: "878",
      sort_by: "vote_average.desc",
      "vote_count.gte": "500",
    },
  },
  {
    key: "documentary",
    group: "collections",
    title: "Документальное",
    description:
      "Настоящие истории о людях, природе, музыке и науке — без вымысла.",
    emoji: "🎙",
    gradient: "linear-gradient(135deg, #263b2c, #08110c)",
    kind: "movie",
    limit: 200,
    badge: "документалки",
    params: {
      with_genres: "99",
      sort_by: "vote_average.desc",
      "vote_count.gte": "200",
    },
  },
  {
    key: "isekai",
    group: "collections",
    title: "Топ иссекаев",
    description:
      "Герои, которые попадают в другой мир: магия, уровни, гильдии и большие приключения.",
    emoji: "🌀",
    gradient: "linear-gradient(135deg, #2d1c46, #0a0614)",
    kind: "tv",
    limit: 200,
    badge: "другой мир",
    params: {
      sort_by: "popularity.desc",
      "vote_count.gte": "20",
    },
    keywordQuery: "isekai",
  },
  {
    key: "anime",
    group: "collections",
    title: "Аниме, которое стоит начать",
    description:
      "Популярные японские сериалы: от школьных историй до фэнтези и киберпанка.",
    emoji: "🌸",
    gradient: "linear-gradient(135deg, #3d1f33, #12070f)",
    kind: "tv",
    limit: 200,
    badge: "аниме",
    params: {
      with_genres: "16",
      with_origin_country: "JP",
      sort_by: "popularity.desc",
      "vote_count.gte": "50",
    },
  },
  {
    key: "doramas",
    group: "collections",
    title: "Дорамы",
    description:
      "Корейские сериалы: романтика, тайны, офисные драмы и неожиданные повороты.",
    emoji: "🇰🇷",
    gradient: "linear-gradient(135deg, #1c3346, #060d14)",
    kind: "tv",
    limit: 200,
    badge: "корея",
    params: {
      with_origin_country: "KR",
      sort_by: "popularity.desc",
      "vote_count.gte": "30",
    },
  },
  {
    key: "thrillers",
    group: "collections",
    title: "Острые ощущения",
    description:
      "Триллеры и детективы, от которых сложно оторваться до самого финала.",
    emoji: "🔪",
    gradient: "linear-gradient(135deg, #3a1a1a, #100505)",
    kind: "movie",
    limit: 200,
    badge: "триллеры",
    params: {
      with_genres: "53",
      sort_by: "vote_average.desc",
      "vote_count.gte": "500",
    },
  },
  {
    key: "romance",
    group: "collections",
    title: "Романтика на вечер",
    description:
      "Истории о любви, встречах и расставаниях — когда хочется тёплого кино.",
    emoji: "💌",
    gradient: "linear-gradient(135deg, #441f2b, #14070c)",
    kind: "movie",
    limit: 200,
    badge: "мелодрамы",
    params: {
      with_genres: "10749",
      sort_by: "popularity.desc",
      "vote_count.gte": "200",
    },
  },
  {
    key: "laugh",
    group: "collections",
    title: "Смех до слёз",
    description:
      "Комедии на любой вкус: от добрых семейных до едких и абсурдных.",
    emoji: "😂",
    gradient: "linear-gradient(135deg, #3c3410, #110e04)",
    kind: "movie",
    limit: 200,
    badge: "комедии",
    params: {
      with_genres: "35",
      sort_by: "popularity.desc",
      "vote_count.gte": "300",
    },
  },
  {
    key: "crime",
    group: "collections",
    title: "Криминальные истории",
    description:
      "Мафия, ограбления, полицейские и адвокаты — кино о преступлении и наказании.",
    emoji: "🕵️",
    gradient: "linear-gradient(135deg, #2a2a2e, #09090b)",
    kind: "movie",
    limit: 200,
    badge: "криминал",
    params: {
      with_genres: "80",
      sort_by: "vote_average.desc",
      "vote_count.gte": "400",
    },
  },
  {
    key: "horror",
    group: "collections",
    title: "Страшно интересно",
    description:
      "Ужасы и мистика: призраки, проклятия и существа из темноты.",
    emoji: "👻",
    gradient: "linear-gradient(135deg, #1f2b22, #050806)",
    kind: "movie",
    limit: 200,
    badge: "хоррор",
    params: {
      with_genres: "27",
      sort_by: "popularity.desc",
      "vote_count.gte": "200",
    },
  },
  {
    key: "soviet",
    group: "collections",
    title: "Советское кино",
    description:
      "Классика СССР: комедии, драмы и приключения, которые знают наизусть.",
    emoji: "🎞",
    gradient: "linear-gradient(135deg, #3a2416, #100805)",
    kind: "movie",
    limit: 200,
    badge: "ссср",
    params: {
      with_origin_country: "SU",
      sort_by: "popularity.desc",
      "vote_count.gte": "20",
    },
  },
  {
    key: "nineties",
    group: "collections",
    title: "Кино 90-х",
    description:
      "Ностальгия по десятилетию: видеосалоны, кассеты и большие хиты.",
    emoji: "📼",
    gradient: "linear-gradient(135deg, #1d3050, #060c14)",
    kind: "movie",
    limit: 200,
    badge: "1990-е",
    params: {
      "primary_release_date.gte": "1990-01-01",
      "primary_release_date.lte": "1999-12-31",
      sort_by: "popularity.desc",
      "vote_count.gte": "100",
    },
  },
  {
    key: "hidden-gems",
    group: "collections",
    title: "Скрытые жемчужины",
    description:
      "Высокие оценки при небольшом числе голосов: хорошее кино, которое легко пропустить.",
    emoji: "💎",
    gradient: "linear-gradient(135deg, #173a3a, #041010)",
    kind: "movie",
    limit: 200,
    badge: "недооценённое",
    params: {
      "vote_average.gte": "7.5",
      "vote_count.gte": "150",
      "vote_count.lte": "2500",
      sort_by: "vote_average.desc",
    },
  },
];

export const CATALOG_MOVIE_GENRES: CatalogFilterOption[] = [
  { id: "28", label: "Боевик" },
  { id: "12", label: "Приключения" },
  { id: "16", label: "Мультфильм" },
  { id: "35", label: "Комедия" },
  { id: "80", label: "Криминал" },
  { id: "99", label: "Документальное" },
  { id: "18", label: "Драма" },
  { id: "10751", label: "Семейное" },
  { id: "14", label: "Фэнтези" },
  { id: "36", label: "История" },
  { id: "27", label: "Ужасы" },
  { id: "10402", label: "Музыка" },
  { id: "9648", label: "Детектив" },
  { id: "10749", label: "Мелодрама" },
  { id: "878", label: "Фантастика" },
  { id: "53", label: "Триллер" },
  { id: "10752", label: "Военное" },
  { id: "37", label: "Вестерн" },
];

export const CATALOG_TV_GENRES: CatalogFilterOption[] = [
  { id: "10759", label: "Боевик и приключения" },
  { id: "16", label: "Мультсериалы" },
  { id: "35", label: "Комедия" },
  { id: "80", label: "Криминал" },
  { id: "99", label: "Документальное" },
  { id: "18", label: "Драма" },
  { id: "10751", label: "Семейное" },
  { id: "10762", label: "Детское" },
  { id: "9648", label: "Детектив" },
  { id: "10764", label: "Реалити" },
  { id: "10765", label: "Фантастика и фэнтези" },
  { id: "10766", label: "Мыльная опера" },
  { id: "10767", label: "Ток-шоу" },
  { id: "10768", label: "Война и политика" },
  { id: "37", label: "Вестерн" },
];

export const CATALOG_COUNTRIES: CatalogFilterOption[] = [
  { id: "RU", label: "Россия" },
  { id: "US", label: "США" },
  { id: "SU", label: "СССР" },
  { id: "GB", label: "Великобритания" },
  { id: "FR", label: "Франция" },
  { id: "DE", label: "Германия" },
  { id: "IT", label: "Италия" },
  { id: "ES", label: "Испания" },
  { id: "JP", label: "Япония" },
  { id: "KR", label: "Южная Корея" },
  { id: "CN", label: "Китай" },
  { id: "IN", label: "Индия" },
  { id: "TR", label: "Турция" },
  { id: "KZ", label: "Казахстан" },
  { id: "UA", label: "Украина" },
  { id: "BY", label: "Беларусь" },
  { id: "GE", label: "Грузия" },
  { id: "AM", label: "Армения" },
  { id: "AZ", label: "Азербайджан" },
  { id: "UZ", label: "Узбекистан" },
  { id: "PL", label: "Польша" },
  { id: "SE", label: "Швеция" },
  { id: "DK", label: "Дания" },
  { id: "NO", label: "Норвегия" },
  { id: "CA", label: "Канада" },
  { id: "AU", label: "Австралия" },
  { id: "BR", label: "Бразилия" },
  { id: "MX", label: "Мексика" },
  { id: "AR", label: "Аргентина" },
  { id: "NL", label: "Нидерланды" },
];

const CURRENT_YEAR = new Date().getFullYear();
export const CATALOG_YEARS = Array.from(
  { length: CURRENT_YEAR - 1949 },
  (_, index) => CURRENT_YEAR - index,
);

export const CATALOG_GENRE_LABELS: Record<string, string> = {
  "28": "Боевик",
  "12": "Приключения",
  "16": "Мультфильм",
  "35": "Комедия",
  "80": "Криминал",
  "99": "Документальное",
  "18": "Драма",
  "10751": "Семейное",
  "14": "Фэнтези",
  "36": "История",
  "27": "Ужасы",
  "10402": "Музыка",
  "9648": "Детектив",
  "10749": "Мелодрама",
  "878": "Фантастика",
  "10752": "Военное",
  "37": "Вестерн",
  "10759": "Боевик и приключения",
  "10762": "Детское",
  "10764": "Реалити",
  "10765": "Фантастика и фэнтези",
  "10766": "Мыльная опера",
  "10767": "Ток-шоу",
  "10768": "Война и политика",
};

export const CATALOG_COUNTRY_LABELS: Record<string, string> =
  Object.fromEntries(CATALOG_COUNTRIES.map((item) => [item.id, item.label]));

export function catalogKindLabel(kind: CatalogKind) {
  return kind === "tv" ? "Сериалы" : "Фильмы";
}

// TMDb отдаёт только номера жанров. Для карточки и добавления на полку
// превращаем их в человеческие названия.
export function catalogGenres(ids: number[] | undefined) {
  return [...new Set(ids ?? [])]
    .map((id) => CATALOG_GENRE_LABELS[String(id)])
    .filter(Boolean)
    .slice(0, 4);
}

export function catalogType(
  kind: CatalogKind,
  genreIds: number[] | undefined,
  language?: string,
  countries?: string[],
): MediaType {
  const animated = (genreIds ?? []).includes(16);
  if (kind === "tv") {
    if (animated && language === "ja") return "anime";
    if (animated) return "animatedSeries";
    if (countries?.includes("KR")) return "dorama";
    return "series";
  }
  return animated ? "cartoon" : "movie";
}

export interface CatalogRequest {
  title: string;
  description: string;
  kind: CatalogKind;
  limit: number;
  params: Record<string, string>;
  keywordQuery?: string;
  // Критерий, по которому построен топ. Для остальных разделов — null.
  criterion: CatalogTopCriterion | null;
}

// Критерии топов: человек может пересобрать топ по рейтингу, числу оценок,
// популярности или новизне. Значения sort_by проверяются на сервере, поэтому
// клиент не может подставить произвольную сортировку.
export const CATALOG_TOP_CRITERIA = [
  {
    id: "rating",
    label: "По рейтингу",
    sortMovie: "vote_average.desc",
    sortTv: "vote_average.desc",
    minVotes: 1000,
  },
  {
    id: "votes",
    label: "По числу оценок",
    sortMovie: "vote_count.desc",
    sortTv: "vote_count.desc",
    minVotes: 200,
  },
  {
    id: "popularity",
    label: "По популярности",
    sortMovie: "popularity.desc",
    sortTv: "popularity.desc",
    minVotes: 100,
  },
  {
    id: "new",
    label: "По новизне",
    sortMovie: "primary_release_date.desc",
    sortTv: "first_air_date.desc",
    minVotes: 30,
  },
] as const;

export type CatalogTopCriterion = (typeof CATALOG_TOP_CRITERIA)[number]["id"];

export function catalogTopCriterion(id: string | null): (typeof CATALOG_TOP_CRITERIA)[number] {
  return (
    CATALOG_TOP_CRITERIA.find((item) => item.id === id) ??
    CATALOG_TOP_CRITERIA[0]
  );
}

// Проверяет запрос с клиента и возвращает только разрешённые параметры TMDb.
// Клиент не может подставить произвольный sort_by или with_genres.
export function resolveCatalogRequest(
  group: string | null,
  id: string | null,
  kindParam: string | null,
  sortParam: string | null = null,
): CatalogRequest | null {
  const kind: CatalogKind = kindParam === "tv" ? "tv" : "movie";
  if (group === "tops" || group === "new" || group === "collections") {
    const def = [...CATALOG_TOPS, ...CATALOG_NEW, ...CATALOG_COLLECTIONS].find(
      (item) => item.group === group && item.key === id,
    );
    if (!def) return null;
    if (group === "tops") {
      const criterion = catalogTopCriterion(sortParam);
      const baseVotes = Number(def.params["vote_count.gte"] ?? criterion.minVotes);
      return {
        title: def.title,
        description: def.description,
        kind: def.kind,
        limit: def.limit,
        params: {
          ...def.params,
          sort_by:
            def.kind === "tv" ? criterion.sortTv : criterion.sortMovie,
          // Свой порог голосов: при сортировке по новизне высокий порог
          // оставил бы только старые фильмы.
          "vote_count.gte": String(
            criterion.id === "rating" ? baseVotes : criterion.minVotes,
          ),
        },
        keywordQuery: def.keywordQuery,
        criterion: criterion.id,
      };
    }
    return {
      title: def.title,
      description: def.description,
      kind: def.kind,
      limit: def.limit,
      params: def.params,
      keywordQuery: def.keywordQuery,
      criterion: null,
    };
  }
  if (group === "genre") {
    const options =
      kind === "tv" ? CATALOG_TV_GENRES : CATALOG_MOVIE_GENRES;
    const genre = options.find((item) => item.id === id);
    if (!genre) return null;
    return {
      title: `${genre.label} — ${catalogKindLabel(kind).toLowerCase()}`,
      description: `Популярные ${kind === "tv" ? "сериалы" : "фильмы"} жанра «${genre.label}» с рейтингом TMDb.`,
      kind,
      limit: 200,
      params: {
        with_genres: genre.id,
        sort_by: "popularity.desc",
        "vote_count.gte": "100",
      },
      criterion: null,
    };
  }
  if (group === "country") {
    const country = CATALOG_COUNTRIES.find((item) => item.id === id);
    if (!country) return null;
    return {
      title: `${country.label} — ${catalogKindLabel(kind).toLowerCase()}`,
      description: `Популярные ${kind === "tv" ? "сериалы" : "фильмы"} из страны «${country.label}» с рейтингом TMDb.`,
      kind,
      limit: 200,
      params: {
        with_origin_country: country.id,
        sort_by: "popularity.desc",
        "vote_count.gte": "50",
      },
      criterion: null,
    };
  }
  if (group === "year") {
    const year = Number(id);
    if (!Number.isInteger(year) || year < 1900 || year > CURRENT_YEAR + 1) {
      return null;
    }
    return {
      title: `${year} год — ${catalogKindLabel(kind).toLowerCase()}`,
      description: `Популярные ${kind === "tv" ? "сериалы" : "фильмы"} ${year} года с рейтингом TMDb.`,
      kind,
      limit: 200,
      params: {
        [kind === "tv" ? "first_air_date_year" : "primary_release_year"]:
          String(year),
        sort_by: "popularity.desc",
        "vote_count.gte": "20",
      },
      criterion: null,
    };
  }
  return null;
}

export interface CatalogItem {
  tmdbId: number;
  kind: CatalogKind;
  title: string;
  originalTitle: string;
  year: number;
  type: MediaType;
  genres: string[];
  country: string;
  posterUrl: string;
  overview: string;
  rating: number | null;
  votes: number;
}

export interface CatalogResponse {
  title: string;
  description: string;
  kind: CatalogKind;
  page: number;
  totalPages: number;
  totalResults: number;
  items: CatalogItem[];
  hasMore: boolean;
  // Критерий топов, если он применялся.
  criterion: CatalogTopCriterion | null;
}

export function catalogItemKey(item: {
  tmdbId: number | null;
  title: string;
  year: number;
}) {
  return item.tmdbId
    ? `tmdb:${item.tmdbId}`
    : `title:${normalizeTitle(item.title)}:${item.year}`;
}

// Добавление из каталога. Полное описание подтянется кнопкой «Обновить из
// TMDb», а для первого появления на полке достаточно карточки каталога.
export function catalogItemToDraft(item: CatalogItem): MovieDraft {
  return {
    tmdbId: item.tmdbId,
    tmdbKind: item.kind,
    title: item.title,
    originalTitle: item.originalTitle,
    type: item.type,
    status: "want",
    year: item.year,
    genres: item.genres,
    country: item.country,
    companies: [],
    description: item.overview,
    posterUrl: item.posterUrl,
    directors: [],
    actors: [],
    cast: [],
    ageRating: "",
    recommended: false,
    durationMin: null,
    seasonsTotal: null,
    seasonCurrent: 1,
    episodesTotal: null,
    episodeDurationMin: null,
    episodeCurrent: 0,
    trackEpisodes: false,
    seasonEpisodes: [],
    rating: null,
    comment: "",
    startDate: "",
    endDate: "",
    collection: "",
    collectionTmdbId: null,
    trailerKey: null,
    listOnly: false,
    listIds: [],
  };
}
