import { STATUS_COLORS, STATUS_LABELS, STATUS_LIST } from "./constants";
import type { StatusDef, WatchStatus } from "./types";

// Палитра для своих статусов. Встроенные цвета берутся из constants.ts,
// а новым статусам человек выбирает оттенок из этого набора.
export const STATUS_COLOR_CHOICES = [
  "#e8b45a",
  "#6ea8fe",
  "#5fd1c5",
  "#6fd3a3",
  "#8fd694",
  "#9b8cff",
  "#f07d7d",
  "#e36d7a",
  "#f5a623",
  "#7dd3fc",
  "#c084fc",
  "#a3a3a3",
];

// Стартовый набор статусов для владельца листа. Встроенные id сохранены,
// чтобы старые тайтлы продолжали находиться в своих автоматических листах.
export function defaultStatusesFor(ownerId: string): StatusDef[] {
  return STATUS_LIST.map((id, order) => ({
    id,
    ownerId,
    label: STATUS_LABELS[id] ?? id,
    color: STATUS_COLORS[id] ?? STATUS_COLOR_CHOICES[order % STATUS_COLOR_CHOICES.length],
    order,
    builtIn: true,
  }));
}

// Набор владельца. Если человек ещё не менял статусы, возвращаем стартовый:
// отдельная миграция для старых полок не нужна.
export function statusesForOwner(
  all: StatusDef[] | undefined,
  ownerId: string,
): StatusDef[] {
  const own = (all ?? []).filter((status) => status.ownerId === ownerId);
  if (own.length === 0) return defaultStatusesFor(ownerId);
  return [...own].sort((a, b) => a.order - b.order);
}

// Подпись статуса. Для чужих/старых id есть запасной вариант из constants.
export function statusLabelOf(
  all: StatusDef[] | undefined,
  ownerId: string,
  status: WatchStatus,
): string {
  return (
    statusesForOwner(all, ownerId).find((item) => item.id === status)?.label ??
    STATUS_LABELS[status] ??
    status
  );
}

export function statusColorOf(
  all: StatusDef[] | undefined,
  ownerId: string,
  status: WatchStatus,
): string {
  return (
    statusesForOwner(all, ownerId).find((item) => item.id === status)?.color ??
    STATUS_COLORS[status] ??
    "#9b8cff"
  );
}

export interface StatusOption {
  value: string;
  label: string;
  color: string;
}

export function statusOptionsOf(
  all: StatusDef[] | undefined,
  ownerId: string,
): StatusOption[] {
  return statusesForOwner(all, ownerId).map((status) => ({
    value: status.id,
    label: status.label,
    color: status.color,
  }));
}

export function optionsFromDefs(statuses: StatusDef[]): StatusOption[] {
  return [...statuses]
    .sort((a, b) => a.order - b.order)
    .map((status) => ({
      value: status.id,
      label: status.label,
      color: status.color,
    }));
}

// Эти id означают «просмотрено» в стартовом наборе. Для своих статусов
// автоматику прогресса сериалов не включаем: неизвестно, что человек имел
// в виду, поэтому он отмечает серии сам.
export function isWatchedStatus(status: WatchStatus): boolean {
  return (
    status === "watched" ||
    status === "watched_continue" ||
    status === "rewatch"
  );
}
