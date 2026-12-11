import type { DemoState, ListDef, Movie, SheetGrant, User } from "./types";

export const EMPTY_GRANT: SheetGrant = {
  index: false,
  view: false,
  hidden: false,
};

export function getGrant(
  access: DemoState["access"],
  sheetOwnerId: string,
  viewerId: string,
): SheetGrant {
  return access[sheetOwnerId]?.[viewerId] ?? EMPTY_GRANT;
}

// Человек скрыт целиком: его не видно ни в списке участников, ни в ленте,
// ни в чужих списках. Главный владелец полки и сам пользователь видят себя.
export function isUserHiddenFrom(
  state: DemoState,
  viewer: User,
  userId: string,
) {
  if (viewer.id === userId) return false;
  if (viewer.role === "owner") return false;
  return Boolean(getGrant(state.access, userId, viewer.id).hidden);
}

// Тайтлы видны только по разрешению. По умолчанию чужой лист не показывается
// даже в списке листов — так скрыт сам факт его существования.
export function getSheetAccessLevel(
  state: DemoState,
  viewer: User,
  sheetOwnerId: string,
): "owner" | "grid-owner" | "index" | "view" | "none" {
  if (viewer.id === sheetOwnerId) return "owner";
  if (viewer.role === "owner") return "grid-owner";
  const grant = getGrant(state.access, sheetOwnerId, viewer.id);
  if (grant.hidden) return "none";
  if (grant.view) return "view";
  if (grant.index) return "index";
  return "none";
}

export function canSeeSheetIndex(
  state: DemoState,
  viewer: User,
  sheetOwnerId: string,
) {
  const level = getSheetAccessLevel(state, viewer, sheetOwnerId);
  return level !== "none";
}

export function canViewSheet(
  state: DemoState,
  viewer: User,
  sheetOwnerId: string,
) {
  const level = getSheetAccessLevel(state, viewer, sheetOwnerId);
  return level !== "none" && level !== "index";
}

export function canEditSheet(
  state: DemoState,
  viewer: User,
  sheetOwnerId: string,
) {
  // Редактировать можно только свой лист. Главный владелец полки управляет
  // доступами и ролями, но чужие тайтлы и статусы не меняет — иначе чужая
  // полка перестаёт быть личной.
  void state;
  if (viewer.id !== sheetOwnerId) return false;
  return viewer.role === "owner" || viewer.role === "editor";
}

// Доступ к листу настраивает главный владелец полки или сам владелец листа:
// каждый решает, кому открыть свою страницу.
export function canManageSheetAccess(
  _state: DemoState,
  viewer: User,
  sheetOwnerId: string,
) {
  void _state;
  return viewer.role === "owner" || viewer.id === sheetOwnerId;
}

export function canEditMovie(state: DemoState, viewer: User, movie: Movie) {
  return canEditSheet(state, viewer, movie.createdBy);
}

export function canViewMovie(state: DemoState, viewer: User, movie: Movie) {
  if (canViewSheet(state, viewer, movie.createdBy)) return true;
  // Участник совместного списка видит тайтлы, которые другие положили в этот
  // список, даже без доступа к чужому листу целиком.
  return movie.listIds.some((listId) => {
    const list = state.lists.find((item) => item.id === listId);
    return list ? canViewList(state, viewer, list) : false;
  });
}

export function canViewList(state: DemoState, viewer: User, list: ListDef) {
  if (viewer.role === "owner") return true;
  if (list.ownerId === viewer.id) return true;
  if (isUserHiddenFrom(state, viewer, list.ownerId)) return false;
  return (
    list.sharedWith.includes(viewer.id) || list.editors.includes(viewer.id)
  );
}

// Добавлять и убирать тайтлы в своём списке может его владелец. В совместном
// списке это разрешено ещё и приглашённым редакторам — но только со своими
// тайтлами. Главный владелец полки в чужой личный список не добавляет.
export function canAddToListItems(viewer: User, list: ListDef) {
  if (viewer.role === "reader") return false;
  if (list.ownerId === viewer.id) return true;
  // Редактор списка может добавлять свои тайтлы — в том числе если доступ
  // выдан ссылкой-приглашением, а не вручную.
  return list.editors.includes(viewer.id);
}

export function canManageList(viewer: User, list: ListDef) {
  // Чужими списками не управляет даже главный владелец полки: он отвечает за
  // доступы и роли, но состав и название чужого списка меняет только владелец.
  return (
    list.ownerId === viewer.id &&
    (viewer.role === "owner" || viewer.role === "editor")
  );
}

export function canEditList(viewer: User, list: ListDef) {
  return (
    list.ownerId === viewer.id &&
    (viewer.role === "owner" || viewer.role === "editor")
  );
}

export function visibleMoviesFor(state: DemoState, viewer: User) {
  return state.movies.filter((movie) => canViewMovie(state, viewer, movie));
}

export function visibleSheetsFor(
  state: DemoState,
  viewer: User,
  users: User[],
) {
  // Свой лист всегда первым: к нему возвращаются чаще всего.
  return users
    .filter((user) => canSeeSheetIndex(state, viewer, user.id))
    .sort((a, b) => {
      if (a.id === viewer.id) return -1;
      if (b.id === viewer.id) return 1;
      return a.name.localeCompare(b.name, "ru");
    });
}

export function visibleListsFor(state: DemoState, viewer: User) {
  return state.lists.filter((list) => canViewList(state, viewer, list));
}

export function updateGrant(
  state: DemoState,
  sheetOwnerId: string,
  viewerId: string,
  patch: Partial<SheetGrant>,
): DemoState {
  const current = getGrant(state.access, sheetOwnerId, viewerId);
  const next: SheetGrant = {
    index: patch.index ?? current.index,
    view: patch.view ?? current.view,
    hidden: patch.hidden ?? current.hidden ?? false,
  };
  if (next.view) next.index = true;
  if (!next.index) next.view = false;
  // Скрытый человек не может одновременно видеть лист.
  if (next.hidden) {
    next.index = false;
    next.view = false;
  }
  return {
    ...state,
    access: {
      ...state.access,
      [sheetOwnerId]: {
        ...(state.access[sheetOwnerId] ?? {}),
        [viewerId]: next,
      },
    },
  };
}

export function exportStateFor(state: DemoState, viewer: User): DemoState {
  const movies = visibleMoviesFor(state, viewer);
  const movieIds = new Set(movies.map((movie) => movie.id));
  const lists = visibleListsFor(state, viewer).map((list) => ({
    ...list,
    sharedWith:
      viewer.role === "owner" || list.ownerId === viewer.id
        ? [...list.sharedWith]
        : [viewer.id],
  }));
  const customTypes = [...state.customTypes];
  let access: DemoState["access"] = {};
  if (viewer.role === "owner") {
    access = state.access;
  } else {
    for (const [sheetOwnerId, grants] of Object.entries(state.access)) {
      const own = grants[viewer.id];
      const isOwnSheet = sheetOwnerId === viewer.id;
      if (!own && !isOwnSheet) continue;
      access[sheetOwnerId] = isOwnSheet ? { ...grants } : {};
      if (own) access[sheetOwnerId][viewer.id] = own;
    }
  }
  return {
    movies,
    lists,
    history: state.history.filter((entry) => movieIds.has(entry.movieId)),
    customTypes,
    access,
  };
}

export function countVisibleMovies(
  state: DemoState,
  viewer: User,
  sheetOwnerId: string,
) {
  if (!canViewSheet(state, viewer, sheetOwnerId)) return 0;
  return state.movies.filter((movie) => movie.createdBy === sheetOwnerId).length;
}
