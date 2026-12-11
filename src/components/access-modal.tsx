"use client";

import { Eye, EyeOff, LockKeyhole, ShieldCheck, UsersRound } from "lucide-react";
import { getGrant } from "@/lib/permissions";
import type { DemoState, SheetGrant, User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar, Badge, Button, Modal } from "./ui";

type Level = "none" | "index" | "view" | "hidden";

const LEVELS: { value: Level; label: string; short: string }[] = [
  { value: "none", label: "Закрыт: не видит ни страницу, ни тайтлы", short: "Закрыт" },
  { value: "index", label: "Только лист: видит, что страница есть, без тайтлов", short: "Лист" },
  { value: "view", label: "Всё: видит страницу и все тайтлы", short: "Всё" },
  { value: "hidden", label: "Скрыт целиком: человека не видно на полке", short: "Скрыт" },
];

function levelOf(grant: SheetGrant): Level {
  if (grant.hidden) return "hidden";
  if (grant.view) return "view";
  if (grant.index) return "index";
  return "none";
}

function patchOf(level: Level): Partial<SheetGrant> {
  if (level === "hidden") return { hidden: true, index: false, view: false };
  if (level === "view") return { hidden: false, index: true, view: true };
  if (level === "index") return { hidden: false, index: true, view: false };
  return { hidden: false, index: false, view: false };
}

const LEVEL_TONE: Record<Level, string> = {
  none: "border-line bg-surface-2 text-muted",
  index: "border-accent/40 bg-accent-soft text-accent",
  view: "border-positive/40 bg-positive/10 text-positive",
  hidden: "border-negative/40 bg-negative/10 text-negative",
};

// Матрица «кто чью страницу видит». Строка — чья страница, столбец — кто
// смотрит. Свою строку настраивает сам владелец страницы, любую — главный
// владелец полки. Владелец полки видит всех всегда, себя скрыть нельзя.
export function AccessModal({
  open,
  onClose,
  state,
  users,
  currentUser,
  onChangeGrant,
}: {
  open: boolean;
  onClose: () => void;
  state: DemoState;
  users: User[];
  currentUser: User;
  onChangeGrant: (
    sheetOwnerId: string,
    viewerId: string,
    patch: Partial<SheetGrant>,
  ) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={
        <span className="flex items-center gap-2">
          <UsersRound className="h-4 w-4 text-accent" />
          Кто что видит
        </span>
      }
      description="Строка — чья страница, столбец — кто её смотрит. Свою страницу настраивает её владелец, любую — главный владелец полки. Доступ к спискам настраивается отдельно, в меню самого списка."
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[9.5px] text-faint">
            <ShieldCheck className="h-3 w-3" />
            Владелец полки видит всех всегда — эти клетки не меняются
          </span>
          <Button variant="primary" size="md" onClick={onClose}>
            Готово
          </Button>
        </div>
      }
    >
      <div className="space-y-3 px-5 py-4">
        <div className="flex flex-wrap gap-1.5">
          {LEVELS.map((level) => (
            <Badge key={level.value} tone="neutral">
              <span
                className={cn(
                  "mr-1 inline-block h-1.5 w-1.5 rounded-full",
                  level.value === "view" && "bg-positive",
                  level.value === "index" && "bg-accent",
                  level.value === "hidden" && "bg-negative",
                  level.value === "none" && "bg-faint",
                )}
              />
              {level.label}
            </Badge>
          ))}
        </div>

        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[560px] border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-surface-2/60">
                <th className="sticky left-0 z-10 bg-surface-2 px-2.5 py-2 text-left font-semibold text-muted">
                  Чья страница ↓ / кто смотрит →
                </th>
                {users.map((viewer) => (
                  <th
                    key={viewer.id}
                    className="px-1.5 py-2 text-center font-medium text-muted"
                  >
                    <span className="flex flex-col items-center gap-1">
                      <Avatar user={viewer} size={22} />
                      <span className="max-w-[64px] truncate">
                        {viewer.id === currentUser.id ? "вы" : viewer.name}
                      </span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((owner) => {
                const rowEditable =
                  currentUser.role === "owner" || currentUser.id === owner.id;
                return (
                  <tr key={owner.id} className="border-t border-line">
                    <th className="sticky left-0 z-10 bg-surface px-2.5 py-2 text-left">
                      <span className="flex items-center gap-2">
                        <Avatar user={owner} size={22} />
                        <span className="min-w-0">
                          <span className="block truncate text-[11px] font-semibold text-ink">
                            {owner.name}
                            {owner.id === currentUser.id && (
                              <span className="ml-1 text-[9px] font-normal text-faint">
                                (вы)
                              </span>
                            )}
                          </span>
                          <span className="block text-[9px] text-faint">
                            {owner.role === "owner"
                              ? "главный владелец"
                              : "своя страница"}
                          </span>
                        </span>
                      </span>
                    </th>
                    {users.map((viewer) => {
                      const self = owner.id === viewer.id;
                      const viewerIsShelfOwner = viewer.role === "owner";
                      const fixed = self || viewerIsShelfOwner;
                      const level = self
                        ? "view"
                        : viewerIsShelfOwner
                          ? "view"
                          : levelOf(getGrant(state.access, owner.id, viewer.id));
                      const locked = !rowEditable || fixed;
                      return (
                        <td key={viewer.id} className="px-1.5 py-2 text-center">
                          {locked ? (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[9.5px] font-semibold",
                                LEVEL_TONE[level as Level],
                              )}
                              title={
                                self
                                  ? "Себя скрыть нельзя"
                                  : viewerIsShelfOwner
                                    ? "Главный владелец полки видит всех"
                                    : "Менять может владелец страницы"
                              }
                            >
                              {level === "view" ? (
                                <Eye className="h-3 w-3" />
                              ) : level === "hidden" ? (
                                <EyeOff className="h-3 w-3" />
                              ) : (
                                <LockKeyhole className="h-3 w-3" />
                              )}
                              {LEVELS.find((item) => item.value === level)?.short}
                            </span>
                          ) : (
                            <select
                              value={level}
                              onChange={(event) =>
                                onChangeGrant(
                                  owner.id,
                                  viewer.id,
                                  patchOf(event.target.value as Level),
                                )
                              }
                              aria-label={`Доступ ${viewer.name} к странице ${owner.name}`}
                              className={cn(
                                "w-full max-w-[92px] cursor-pointer rounded-lg border px-1.5 py-1 text-[9.5px] font-semibold outline-none transition focus:border-accent",
                                LEVEL_TONE[level],
                              )}
                            >
                              {LEVELS.map((item) => (
                                <option key={item.value} value={item.value}>
                                  {item.short}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="rounded-lg border border-line bg-surface-2/50 px-2.5 py-2 text-[9.5px] leading-relaxed text-faint">
          «Скрыт целиком» убирает человека из чужих списков участников, ленты и
          подборок. Доступ «Только лист» показывает название страницы, но тайтлы
          остаются закрытыми.
        </p>
      </div>
    </Modal>
  );
}
