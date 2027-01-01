import type {
  Accent,
  Filters,
  Settings,
  SortState,
  TableColumnKey,
  TypeDef,
  User,
  UserRole,
  WatchStatus,
} from "./types";

export const CURRENT_USER_ID = "u1";

export const USERS: User[] = [
  {
    id: "u1",
    name: "Ильназ",
    initials: "И",
    color: "#e8b45a",
    role: "owner",
  },
  {
    id: "u2",
    name: "Аня",
    initials: "А",
    color: "#e36d7a",
    role: "editor",
  },
  {
    id: "u3",
    name: "Марк",
    initials: "М",
    color: "#6ea8fe",
    role: "reader",
  },
];

export function setActiveUsers(next: User[]) {
  USERS.splice(0, USERS.length, ...next);
}

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Владелец",
  editor: "Редактор",
  reader: "Читатель",
  none: "Нет доступа",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  owner:
    "Видит и редактирует все листы. Может выдавать доступ к любому листу и списку.",
  editor:
    "Редактирует только свой лист. Чужие листы может смотреть, если владелец листа открыл доступ.",
  reader:
    "Ничего не редактирует. Чужие листы может смотреть только с разрешения владельца листа.",
  none:
    "Аккаунт ещё не получил доступ. Нужно ввести код приглашения от владельца полки.",
};

export const DEFAULT_TYPES: TypeDef[] = [
  { id: "movie", label: "Фильм", episodic: false },
  { id: "series", label: "Сериал", episodic: true },
  { id: "cartoon", label: "Мультфильм", episodic: false },
  { id: "animatedSeries", label: "Мультсериал", episodic: true },
  { id: "anime", label: "Аниме", episodic: false },
  { id: "dorama", label: "Дорама", episodic: true },
];

// «Другое» больше не выбирается в интерфейсе, но старые тайтлы с этим типом
// должны отображаться по-человечески.
export const LEGACY_TYPE_LABELS: Record<string, string> = {
  other: "Другое",
};

export const TYPE_LABELS: Record<string, string> = {
  ...Object.fromEntries(DEFAULT_TYPES.map((type) => [type.id, type.label])),
  ...LEGACY_TYPE_LABELS,
};

export const TYPE_OPTIONS = DEFAULT_TYPES.map((type) => ({
  value: type.id,
  label: type.label,
}));

export const CUSTOM_TYPE_PREFIX = "custom:";

export const SERIES_TYPES = new Set(
  DEFAULT_TYPES.filter((type) => type.episodic).map((type) => type.id),
);

export const STATUS_LABELS: Record<WatchStatus, string> = {
  watched: "Просмотрено",
  watched_continue: "Просмотрено, будет продолжение",
  rewatch: "Пересмотреть",
  watching: "Смотрю",
  want: "Хочу посмотреть",
  postponed: "Отложено",
  dropped: "Брошено",
};

export const STATUS_DESCRIPTIONS: Record<WatchStatus, string> = {
  watching: "Начато и ждёт следующей серии",
  rewatch: "Хочется пересмотреть — уже знакомое и любимое",
  want: "Очередь на вечер, выходные и отпуск",
  postponed: "Вернуться к этому точно стоит, но не сегодня",
  watched: "Завершённые фильмы и сериалы — с оценками и впечатлениями",
  watched_continue:
    "Всё вышедшее просмотрено, но вы ждёте продолжение или новый сезон",
  dropped: "Не зашло — и это тоже часть истории",
};

export const STATUS_OPTIONS = (
  Object.keys(STATUS_LABELS) as WatchStatus[]
).map((value) => ({ value, label: STATUS_LABELS[value] }));

export const STATUS_LIST: WatchStatus[] = [
  "watching",
  "rewatch",
  "want",
  "postponed",
  "watched",
  "watched_continue",
  "dropped",
];

export const STATUS_COLORS: Record<WatchStatus, string> = {
  watched: "#6fd3a3",
  watched_continue: "#8fd694",
  rewatch: "#5fd1c5",
  watching: "#e8b45a",
  want: "#6ea8fe",
  postponed: "#9b8cff",
  dropped: "#f07d7d",
};

export const STATUS_ORDER: Record<WatchStatus, number> = {
  watching: 0,
  rewatch: 1,
  want: 2,
  postponed: 3,
  watched: 4,
  watched_continue: 5,
  dropped: 6,
};

export const FIELD_LABELS: Record<string, string> = {
  created: "Добавление",
  title: "Название",
  originalTitle: "Оригинальное название",
  type: "Тип",
  status: "Статус",
  year: "Год",
  genres: "Жанры",
  country: "Страна",
  description: "Описание",
  posterUrl: "Постер",
  directors: "Режиссёры",
  actors: "Главные актёры",
  ageRating: "Возрастной рейтинг",
  recommended: "Рекомендую",
  durationMin: "Длительность",
  seasonsTotal: "Всего сезонов",
  seasonCurrent: "Текущий сезон",
  episodesTotal: "Серий в сезоне",
  episodeDurationMin: "Длительность серии",
  episodeCurrent: "Текущая серия",
  episodesWatched: "Просмотрено серий",
  rating: "Оценка",
  comment: "Комментарий",
  startDate: "Дата начала",
  endDate: "Дата завершения",
  rewatches: "Пересмотры",
  collection: "Коллекция",
  trailerKey: "Трейлер",
  listOnly: "Только в списке",
  listIds: "Списки",
};

export const GENRES = [
  "драма",
  "фантастика",
  "триллер",
  "комедия",
  "криминал",
  "боевик",
  "приключения",
  "детектив",
  "романтика",
  "аниме",
  "мультфильм",
  "исторический",
  "ужасы",
  "документальный",
  "фэнтези",
  "вестерн",
  "военный",
  "музыкальный",
];

export const ACCENTS: { value: Accent; label: string }[] = [
  { value: "gold", label: "Золото" },
  { value: "rose", label: "Коралл" },
  { value: "violet", label: "Фиалка" },
  { value: "teal", label: "Бирюза" },
  { value: "blue", label: "Лазурь" },
];

export const LIST_COLORS = [
  "#e8b45a",
  "#e36d7a",
  "#9b8cff",
  "#5fd1c5",
  "#6ea8fe",
  "#f29f67",
  "#78c99a",
  "#d98cc8",
  "#c9b458",
  "#8d9bb5",
];

export const LIST_EMOJIS = [
  "🍿",
  "🎬",
  "🎞️",
  "🎥",
  "📺",
  "🌙",
  "❤️",
  "🧡",
  "💛",
  "💚",
  "💙",
  "💜",
  "🖤",
  "🤍",
  "🔥",
  "✨",
  "⭐",
  "🌟",
  "💫",
  "👽",
  "🦸",
  "🦹",
  "🧙",
  "🧛",
  "🧟",
  "🤖",
  "😂",
  "😭",
  "😱",
  "🥲",
  "😎",
  "🤯",
  "🕵️",
  "👻",
  "🎃",
  "💀",
  "🏆",
  "🥇",
  "🎯",
  "🎲",
  "🌊",
  "🌋",
  "🏔️",
  "🌌",
  "🚀",
  "🛸",
  "🧠",
  "💡",
  "🎵",
  "🎸",
  "🎮",
  "🕹️",
  "📚",
  "📖",
  "☕",
  "🍕",
  "🍰",
  "🍷",
  "🥂",
  "🧸",
  "🐱",
  "🐶",
  "🦊",
  "🐻",
  "🦁",
  "🐼",
  "🌈",
  "❄️",
  "☀️",
  "🌹",
];

// Порядок столбцов по умолчанию. Человек может переставить их стрелками в
// «Оформлении» — порядок сохраняется в этом браузере.
export const DEFAULT_COLUMN_ORDER: TableColumnKey[] = [
  "index",
  "title",
  "type",
  "status",
  "genres",
  "credits",
  "episodes",
  "year",
  "rating",
  "dates",
  "comment",
  "updated",
  "actions",
];

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  accent: "gold",
  density: "cozy",
  layout: "table",
  poster: "md",
  showPosters: true,
  defaultStatus: "want",
  useLastStatus: false,
  showOverlaps: true,
  columns: {
    type: true,
    genres: true,
    credits: true,
    dates: true,
    comment: true,
    rating: true,
    episodes: true,
    year: true,
    updated: true,
    actions: true,
  },
  columnWidths: {},
  columnOrder: [...DEFAULT_COLUMN_ORDER],
};

// Ширины по умолчанию для таблицы. Человек может тянуть границы столбцов —
// значения сохраняются в настройках браузера.
export const DEFAULT_COLUMN_WIDTHS: Record<TableColumnKey, number> = {
  index: 44,
  title: 260,
  type: 104,
  status: 138,
  genres: 150,
  credits: 190,
  episodes: 132,
  year: 62,
  rating: 82,
  dates: 140,
  comment: 190,
  updated: 124,
  actions: 48,
};

export const TABLE_COLUMNS: {
  key: TableColumnKey;
  label: string;
  min: number;
}[] = [
  { key: "index", label: "№", min: 32 },
  { key: "title", label: "Тайтл", min: 160 },
  { key: "type", label: "Тип", min: 80 },
  { key: "status", label: "Статус", min: 100 },
  { key: "genres", label: "Жанры", min: 90 },
  { key: "credits", label: "Режиссёры / актёры", min: 110 },
  { key: "episodes", label: "Серии / время", min: 100 },
  { key: "year", label: "Год", min: 54 },
  { key: "rating", label: "Оценка", min: 64 },
  { key: "dates", label: "Даты", min: 90 },
  { key: "comment", label: "Комментарий", min: 100 },
  { key: "updated", label: "Обновлено", min: 90 },
  { key: "actions", label: "Действия", min: 44 },
];

export const DEFAULT_FILTERS: Filters = {
  query: "",
  types: [],
  statuses: [],
  genres: [],
  tags: [],
  countries: [],
  companies: [],
  collections: [],
  directors: [],
  actors: [],
  missingFields: [],
  yearFrom: "",
  yearTo: "",
  ratingFrom: null,
  ratingTo: null,
  dateMode: "all",
  commentMode: "all",
  tmdbMode: "all",
};

export const DEFAULT_SORT: SortState = {
  key: "updatedAt",
  dir: "desc",
};

export const LIST_ACCESS_LABELS = {
  none: "Нет доступа",
  index: "Видит в списке листов",
  view: "Может смотреть тайтлы",
} as const;

// Уровни доступа к чужому листу в окне «Кто что видит».
export const GRANT_CHOICES = [
  { value: "none", label: "Закрыт", hint: "Не видит ни листа, ни тайтлов" },
  {
    value: "index",
    label: "Только лист",
    hint: "Видит название листа без тайтлов",
  },
  { value: "view", label: "Всё", hint: "Видит лист и все тайтлы" },
  {
    value: "hidden",
    label: "Скрыт",
    hint: "Человек закрыт целиком: его не видно в участниках, списках и ленте",
  },
] as const;

export type GrantChoice = (typeof GRANT_CHOICES)[number]["value"];

export const DEMO_ACCESS_KEY = "kinopolka.access.v2";
