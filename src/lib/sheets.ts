import { STATUS_LABELS } from "./constants";
import type { ListDef, Movie, User, WatchStatus } from "./types";

export type SheetId =
  | `sheet:${string}`
  | `list:${string}`
  | WatchStatus;

export interface SheetMeta {
  id: SheetId;
  title: string;
  description: string;
}

export function isUserSheet(sheetId: SheetId): sheetId is `sheet:${string}` {
  return sheetId.startsWith("sheet:");
}

export function isListSheet(sheetId: SheetId): sheetId is `list:${string}` {
  return sheetId.startsWith("list:");
}

export function sheetOwnerId(sheetId: SheetId): string | null {
  return isUserSheet(sheetId) ? sheetId.slice("sheet:".length) : null;
}

export function listIdOfSheet(sheetId: SheetId): string | null {
  return isListSheet(sheetId) ? sheetId.slice("list:".length) : null;
}

export function getSheetMeta(
  sheetId: SheetId,
  lists: ListDef[],
  users: User[],
): SheetMeta {
  if (isListSheet(sheetId)) {
    const list = lists.find((item) => item.id === listIdOfSheet(sheetId));
    if (list) {
      return {
        id: sheetId,
        title: list.emoji ? `${list.emoji} ${list.title}` : list.title,
        description: list.description,
      };
    }
    return {
      id: sheetId,
      title: "Список",
      description: "Пользовательский список",
    };
  }
  if (isUserSheet(sheetId)) {
    const owner = users.find((user) => user.id === sheetOwnerId(sheetId));
    return {
      id: sheetId,
      title: `Лист · ${owner?.name ?? "неизвестный"}`,
      description: owner
        ? `Личные тайтлы ${owner.name}. Доступ к названиям открывает только владелец листа или главный владелец полки.`
        : "Личный лист пользователя.",
    };
  }
  return {
    id: sheetId,
    title: STATUS_LABELS[sheetId] ?? "Лист",
    description:
      "Автоматическая подборка по статусу внутри выбранного листа. Обновляется вместе с таблицей.",
  };
}

export function movieInSheet(movie: Movie, sheetId: SheetId) {
  if (isUserSheet(sheetId)) {
    return movie.createdBy === sheetOwnerId(sheetId);
  }
  if (isListSheet(sheetId)) {
    return movie.listIds.includes(listIdOfSheet(sheetId) ?? "");
  }
  return movie.status === sheetId;
}
