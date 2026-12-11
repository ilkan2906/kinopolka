import type {
  BlacklistEntry,
  DemoState,
  ListDef,
  ListJoinRequest,
  Movie,
  MovieDraft,
  Recommendation,
  RecommendationStatus,
  SheetGrant,
  StatusDef,
  TagDef,
  User,
  UserRole,
} from "./types";

export interface InviteRow {
  id: string;
  code: string;
  role: "editor" | "reader";
  created_by: string;
  sheet_owner_id: string;
  note: string;
  used_by: string | null;
  used_at: string | null;
  created_at: string;
}

export interface PendingItem {
  id: string;
  kind: "add" | "update" | "delete";
  movieId: string;
  ownerId: string;
  at: string;
  draft?: MovieDraft;
  patch?: Partial<Movie>;
}

export interface AppStore {
  state: DemoState;
  hydrated: boolean;
  currentUser: User;
  users: User[];
  mode: "demo" | "cloud";
  switchUser: (userId: string) => void;
  setUserRole: (
    userId: string,
    role: Exclude<UserRole, "owner">,
  ) => boolean | Promise<boolean>;
  renameUser: (userId: string, name: string) => boolean | Promise<boolean>;
  deleteUser: (userId: string) => boolean | Promise<boolean>;
  addMovie: (draft: MovieDraft, sheetOwnerId?: string) => string | null;
  updateMovie: (
    id: string,
    patch: Partial<Movie>,
    options?: { history?: boolean },
  ) => void;
  deleteMovie: (id: string) => void;
  bulkUpdateMovies: (ids: string[], patch: Partial<Movie>) => number;
  bulkDeleteMovies: (ids: string[]) => number;
  bulkAddToList: (ids: string[], listId: string) => number;
  // Создать тег в общем реестре. Возвращает существующий, если название уже
  // есть. appMode === "demo" отвечает синхронно, облако — промисом.
  createTag: (
    name: string,
    source?: "tmdb" | "user",
    tmdbId?: number | null,
  ) => TagDef | null | Promise<TagDef | null>;
  addCustomType: (label: string, episodic: boolean) => string | null;
  deleteCustomType: (id: string) => boolean;
  // Свои статусы. Каждый меняет только набор своего листа; чужой набор
  // доступен лишь для чтения.
  addStatus: (
    label: string,
    color: string,
  ) => StatusDef | null | Promise<StatusDef | null>;
  updateStatus: (
    id: string,
    patch: { label?: string; color?: string },
  ) => boolean | Promise<boolean>;
  deleteStatus: (id: string) => boolean | Promise<boolean>;
  moveStatus: (id: string, direction: "up" | "down") => boolean | Promise<boolean>;
  // Советы друзьям. Отправитель выбирает получателей и пишет комментарий.
  sendRecommendation: (
    movie: Movie,
    toUserIds: string[],
    comment: string,
  ) => number | Promise<number>;
  respondRecommendation: (
    id: string,
    status: Exclude<RecommendationStatus, "new">,
  ) => void | Promise<void>;
  deleteRecommendation: (id: string) => void | Promise<void>;
  recommendations: Recommendation[];
  addList: (input: {
    title: string;
    description: string;
    color?: string;
    emoji?: string;
    shared?: boolean;
    editors?: string[];
  }) => string | null;
  updateList: (
    id: string,
    patch: Partial<
      Pick<
        ListDef,
        "title" | "description" | "color" | "emoji" | "shared" | "editors"
      >
    >,
  ) => void;
  deleteList: (id: string) => void;
  toggleMovieInList: (movieId: string, listId: string) => void;
  toggleListMember: (listId: string, userId: string) => void;
  setListEditor: (listId: string, userId: string, canEdit: boolean) => void;
  setGrant: (
    sheetOwnerId: string,
    viewerId: string,
    patch: Partial<SheetGrant>,
  ) => void;
  revertHistory: (entryId: string) => void;
  // Удалить историю изменений за диапазон дат включительно. Доступно
  // владельцу полки; возвращает число удалённых записей.
  deleteHistoryRange: (from: string, to: string) => number | Promise<number>;
  // Заметки пользователя. В облаке синхронизируются между устройствами,
  // в демо-режиме живут в localStorage.
  loadNote: (userId: string) => Promise<string | null>;
  saveNote: (userId: string, html: string) => Promise<boolean>;
  importState: (next: unknown) => boolean | Promise<boolean>;
  resetDemo: () => void | Promise<void>;
  invites?: InviteRow[];
  pendingUsers?: User[];
  cleanupPendingUsers?: () => Promise<number>;
  dataError?: string | null;
  isOnline?: boolean;
  pendingCount?: number;
  pendingItems?: PendingItem[];
  discardPending?: (id: string) => void;
  updatePendingDraft?: (id: string, draft: MovieDraft) => void;
  syncing?: boolean;
  syncPending?: () => void | Promise<void>;
  creditsWarning?: boolean;
  dismissCreditsWarning?: () => void;
  createInvite?: (
    role: "editor" | "reader",
    sheetOwnerId: string,
  ) => Promise<string | null>;
  removeInvite?: (id: string) => Promise<void>;
  signOut?: () => Promise<void>;
  // Удаление своего аккаунта: профиль, тайтлы и доступы исчезают навсегда.
  deleteMyAccount?: () => Promise<{ error: string | null }>;
  // Сколько занято в базе Supabase и сколько осталось до лимита.
  dbUsage?: () => Promise<DbUsage | null>;
  // Чёрный список новых частей TMDb.
  blacklist: BlacklistEntry[];
  blacklistTmdb: (input: {
    tmdbId: number;
    kind: "movie" | "tv";
    title: string;
  }) => void;
  unblacklistTmdb: (tmdbId: number, kind: "movie" | "tv") => void;
  // Постоянная ссылка-приглашение в список.
  shareList: (listId: string) => Promise<string | null>;
  // Вернуть список в личный: убрать ссылку и участников.
  makeListPrivate?: (listId: string) => Promise<void>;
  // Вступление в список по ссылке. Возвращает id списка или текст ошибки.
  joinListByToken: (
    token: string,
  ) => Promise<{
    listId: string | null;
    error: string | null;
    pending?: boolean;
  }>;
  // Заявки на доступ к совместным спискам (видит главный владелец).
  joinRequests?: ListJoinRequest[];
  // Смена почты: свою — сам пользователь, чужую — владелец полки.
  changeEmail?: (
    userId: string,
    email: string,
  ) => Promise<{ error: string | null }>;
  // Смена логина: по нему тоже можно войти вместо почты.
  changeUsername?: (
    userId: string,
    username: string,
  ) => Promise<{ error: string | null }>;
  // Перечитать профиль и данные: кнопка «Проверить доступ» после одобрения.
  refreshProfile?: () => Promise<void>;
  // Вход по коду: показать/пересоздать личный код после входа.
  loginCode?: string | null;
  loginCodeBusy?: boolean;
  ensureLoginCode?: () => Promise<{ code: string | null; error: string | null }>;
  regenerateLoginCode?: () => Promise<{
    code: string | null;
    error: string | null;
  }>;
}

export interface DbUsage {
  bytes: number;
  limitBytes: number;
  percent: number;
}
