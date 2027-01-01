export type MediaType = string;

// Статус — это идентификатор пользовательского статуса. Встроенные статусы
// сохранили прежние id, а свои получают id вида "status:<uuid>". Поэтому тип
// больше не является закрытым списком: каждый лист живёт со своим набором.
export type WatchStatus = string;

// Статус конкретного пользователя. Наборы у людей независимы: изменение
// названия или удаление статуса не затрагивает чужие листы.
export interface StatusDef {
  id: string;
  ownerId: string;
  label: string;
  color: string;
  order: number;
  // Встроенный статус пришёл из стартового набора и сохраняет знакомый id.
  builtIn?: boolean;
}

export type ViewMode =
  | "table"
  | "stats"
  | "lists"
  | "catalog"
  | "activity"
  | "guide"
  | "notes"
  | "overlaps"
  | "continue"
  | "recommendations";

export type ThemeMode = "dark" | "light";

export type Accent = "gold" | "rose" | "violet" | "teal" | "blue";

export type Density = "cozy" | "compact";

export type PosterSize = "sm" | "md" | "lg";

export type UserRole = "owner" | "editor" | "reader" | "none";

// Сезон из TMDb: сколько в нём серий. Нужен, чтобы человек не мог указать
// больше серий, чем реально вышло, и чтобы прогресс считался по факту.
export interface SeasonInfo {
  season: number;
  episodes: number;
  name?: string;
  airDate?: string;
}

export type SheetAccessLevel = "none" | "index" | "view";

export interface User {
  id: string;
  name: string;
  initials: string;
  color: string;
  role: UserRole;
  email?: string;
  // Логин для входа. Необязателен у старых аккаунтов, которые входили по почте.
  username?: string;
}

// Новые части коллекций, которые человек скрыл из «Обновить из TMDb».
export interface BlacklistEntry {
  id: string;
  ownerId: string;
  tmdbId: number;
  kind: "movie" | "tv";
  title: string;
  createdAt: string;
}

// Заявка на доступ к совместному списку по ссылке. Пока владелец полки не
// выдал роль, человек не видит чужих листов.
export interface ListJoinRequest {
  id: string;
  listId: string;
  listTitle: string;
  userId: string;
  userName: string;
  status: "pending" | "approved" | "declined";
  createdAt: string;
}

export interface TypeDef {
  id: string;
  label: string;
  episodic: boolean;
  custom?: boolean;
  // Свой тип принадлежит тому, кто его создал. Другие не могут выбрать его
  // у себя, но могут фильтровать по нему чужие листы.
  createdBy?: string;
}

// Актёр из TMDb: имя, роль и ссылка на фото. Для мультфильмов и аниме здесь
// же лежат актёры озвучки — TMDb хранит их в том же списке.
export interface CastMember {
  name: string;
  character: string;
  profileUrl: string;
}

// Один пересмотр: когда начал и когда закончил смотреть заново.
// Даты — строки "ГГГГ-ММ-ДД", как в startDate/endDate первого просмотра.
export interface Rewatch {
  startDate: string;
  endDate: string;
}

// Тег — общая метка для тайтлов. Встроенные теги приходят из ключевых слов
// TMDb, пользовательские создаёт любой участник полки. Реестр общий: тег,
// созданный одним человеком, сразу доступен остальным.
export interface TagDef {
  id: string;
  name: string;
  source: "tmdb" | "user";
  tmdbId?: number | null;
  createdBy?: string;
  createdAt?: string;
}

export interface Movie {
  id: string;
  // Номер тайтла в TMDb. Нужен, чтобы не добавлять один и тот же фильм дважды
  // и отличать «уже есть у меня» от «есть у друга».
  tmdbId: number | null;
  // TMDb различает фильмы и сериалы, а по одному номеру это не понять.
  // Нужно, чтобы «Обновить из TMDb» знал, какой раздел запрашивать.
  tmdbKind?: "movie" | "tv" | null;
  title: string;
  originalTitle: string;
  type: MediaType;
  status: WatchStatus;
  year: number;
  genres: string[];
  country: string;
  // Компании-производители из TMDb. Показываем в карточке и обновляем
  // кнопкой «Обновить из TMDb».
  companies: string[];
  // Теги: ключевые слова TMDb и метки, созданные людьми. Храним названия,
  // чтобы тег было видно даже без загрузки реестра.
  tags?: string[];
  description: string;
  posterUrl: string;
  directors: string[];
  actors: string[];
  // Подробный список актёров с ролями и фотографиями. Старые записи могут
  // обходиться без него — тогда показываем только имена из actors.
  cast?: CastMember[];
  ageRating: string;
  recommended: boolean;
  durationMin: number | null;
  seasonsTotal: number | null;
  seasonCurrent: number;
  episodesTotal: number | null;
  episodeDurationMin: number | null;
  episodeCurrent: number;
  // Хронометраж ведётся только если человек сам его включил. Пока выключен,
  // в таблице показывается обычная длительность, а серии не считаются.
  trackEpisodes?: boolean;
  // Сколько серий в каждом сезоне по данным TMDb.
  seasonEpisodes?: SeasonInfo[];
  rating: number | null;
  comment: string;
  startDate: string;
  endDate: string;
  // Все пересмотры по порядку: тайтл можно пересматривать сколько угодно раз.
  rewatches?: Rewatch[];
  collection: string;
  // Номер официальной коллекции TMDb — по нему подтягиваются новые части.
  collectionTmdbId?: number | null;
  // Ключ трейлера YouTube. Храним только ключ, а не целую ссылку.
  trailerKey?: string | null;
  // Ссылка на видео для просмотра в карточке: Rutube, YouTube, VK и т.п.
  watchUrl?: string | null;
  // Где досмотрели на сайте: сезон, серия, минута и когда (ISO).
  watchSeason?: number | null;
  watchEpisode?: number | null;
  watchMinute?: number | null;
  watchedAt?: string | null;
  watchMode?: "player" | "wparty" | null;
  wpartyUrl?: string | null;
  // Тайтл добавлен в чужой совместный список и не должен попадать в личный
  // лист того, кто его добавил.
  listOnly?: boolean;
  listIds: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface MovieDraft {
  tmdbId?: number | null;
  tmdbKind?: "movie" | "tv" | null;
  title: string;
  originalTitle: string;
  type: MediaType;
  status: WatchStatus;
  year: number;
  genres: string[];
  country: string;
  companies: string[];
  tags?: string[];
  description: string;
  posterUrl: string;
  directors: string[];
  actors: string[];
  cast?: CastMember[];
  ageRating: string;
  recommended: boolean;
  durationMin: number | null;
  seasonsTotal: number | null;
  seasonCurrent: number;
  episodesTotal: number | null;
  episodeDurationMin: number | null;
  episodeCurrent: number;
  trackEpisodes?: boolean;
  seasonEpisodes?: SeasonInfo[];
  rating: number | null;
  comment: string;
  startDate: string;
  endDate: string;
  rewatches?: Rewatch[];
  collection: string;
  collectionTmdbId?: number | null;
  trailerKey?: string | null;
  watchUrl?: string | null;
  watchSeason?: number | null;
  watchEpisode?: number | null;
  watchMinute?: number | null;
  watchedAt?: string | null;
  watchMode?: "player" | "wparty" | null;
  wpartyUrl?: string | null;
  listOnly?: boolean;
  listIds: string[];
}

export interface ListDef {
  id: string;
  title: string;
  description: string;
  color: string;
  emoji: string;
  ownerId: string;
  // Личный список ведёт только владелец. Совместный могут наполнять
  // приглашённые редакторы — каждый своими тайтлами.
  shared: boolean;
  sharedWith: string[];
  editors: string[];
  // Постоянный токен ссылки-приглашения. По нему новый участник получает
  // доступ к списку и право добавлять свои тайтлы.
  shareToken?: string | null;
  createdAt: string;
}

export interface HistoryEntry {
  id: string;
  movieId: string;
  field: string;
  oldValue: unknown;
  newValue: unknown;
  userId: string;
  at: string;
}

export interface SheetGrant {
  index: boolean;
  view: boolean;
  // Человек скрыт целиком: не видно ни его листа, ни его списков, ни его
  // действий в ленте. Отличается от «скрыт лист», когда участник виден.
  hidden?: boolean;
}

// Совет другу. Хранится снимок тайтла: совет остаётся читаемым, даже если
// отправитель потом удалит тайтл из своего листа.
export type RecommendationStatus = "new" | "kept" | "declined" | "added";

export interface Recommendation {
  id: string;
  fromUserId: string;
  toUserId: string;
  // id тайтла в листе отправителя. Необязателен: тайтл могли удалить.
  movieId: string | null;
  title: string;
  originalTitle: string;
  type: MediaType;
  year: number;
  genres: string[];
  country: string;
  overview: string;
  posterUrl: string;
  durationMin: number | null;
  tmdbId: number | null;
  tmdbKind?: "movie" | "tv" | null;
  comment: string;
  status: RecommendationStatus;
  createdAt: string;
  respondedAt?: string | null;
}

export interface DemoState {
  movies: Movie[];
  lists: ListDef[];
  history: HistoryEntry[];
  customTypes: TypeDef[];
  access: Record<string, Record<string, SheetGrant>>;
  blacklist?: BlacklistEntry[];
  // Общий реестр тегов. Хранится отдельно от тайтлов, чтобы созданный тег
  // появлялся у всех, даже если его ещё никто не назначил.
  tags?: TagDef[];
  // Наборы статусов по владельцам листов. Пустой набор означает стартовый
  // набор статусов — так старые полки работают без миграции.
  statuses?: StatusDef[];
  // Советы друзьям: снимок тайтла, комментарий и состояние ответа.
  recommendations?: Recommendation[];
}

// Название, тип и статус — обязательные колонки, их скрыть нельзя.
// Остальные пользователь включает и выключает сам.
export interface ColumnSettings {
  type: boolean;
  genres: boolean;
  credits: boolean;
  dates: boolean;
  comment: boolean;
  rating: boolean;
  episodes: boolean;
  year: boolean;
  updated: boolean;
  actions: boolean;
}

// Как показывать список тайтлов: привычная таблица, плитка с постерами
// или компактный список строками.
export type MovieLayout = "table" | "grid" | "list";

export interface Settings {
  theme: ThemeMode;
  accent: Accent;
  density: Density;
  layout: MovieLayout;
  poster: PosterSize;
  showPosters: boolean;
  // Статус, который ставится новому тайтлу по умолчанию.
  defaultStatus: WatchStatus;
  // Если включено, новый тайтл получает статус последнего изменённого
  // своего тайтла — например, «просмотрено» для продолжения.
  useLastStatus: boolean;
  columns: ColumnSettings;
  // Ширины столбцов в пикселях — как в Excel: человек тянет границу
  // заголовка, и ширина запоминается в этом браузере.
  columnWidths?: Partial<Record<TableColumnKey, number>>;
  // Порядок столбцов в таблице. Меняется стрелками в «Оформлении».
  columnOrder?: TableColumnKey[];
  // Показывать совпадения с чужими листами: кнопку «Совпадения» и подсказки
  // при добавлении нового тайтла. Функцию можно выключить целиком.
  showOverlaps: boolean;
}

export type TableColumnKey =
  | "index"
  | "title"
  | "type"
  | "status"
  | "genres"
  | "credits"
  | "episodes"
  | "year"
  | "rating"
  | "dates"
  | "comment"
  | "updated"
  | "actions";

// Поля, за заполненностью которых следим. Пустые значения можно отфильтровать
// и увидеть прямо в таблице.
export type KeyField =
  | "title"
  | "originalTitle"
  | "year"
  | "country"
  | "companies"
  | "genres"
  | "directors"
  | "actors"
  | "ageRating"
  | "description"
  | "trailerKey"
  | "duration";

export interface Filters {
  query: string;
  types: MediaType[];
  statuses: WatchStatus[];
  genres: string[];
  tags: string[];
  // Можно выбрать несколько стран, коллекций, компаний, режиссёров и актёров.
  countries: string[];
  companies: string[];
  collections: string[];
  directors: string[];
  actors: string[];
  // Показывать тайтлы, у которых пусто хотя бы одно из выбранных полей.
  missingFields: KeyField[];
  yearFrom: string;
  yearTo: string;
  ratingFrom: number | null;
  ratingTo: number | null;
  dateMode: "all" | "with" | "without";
  commentMode: "all" | "with" | "without";
  // Показывать все тайтлы, только без TMDb или только из TMDb.
  tmdbMode: "all" | "missing" | "linked";
}

export type SortKey =
  | "title"
  | "year"
  | "rating"
  | "updatedAt"
  | "episodes"
  | "watched";

export interface SortState {
  key: SortKey;
  dir: "asc" | "desc";
}

export interface CatalogItem {
  id: string;
  title: string;
  originalTitle: string;
  type: MediaType;
  year: number;
  genres: string[];
  country: string;
  description: string;
  durationMin: number | null;
  seasonsTotal: number | null;
  episodesTotal: number | null;
  episodeDurationMin: number | null;
  collection?: string;
}

export interface CollectionSummary {
  name: string;
  movies: Movie[];
  watchedCount: number;
}
