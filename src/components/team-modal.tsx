"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Link2,
  Loader2,
  Mail,
  Pencil,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { ListJoinRequest, User } from "@/lib/types";
import { cn, roleLabel } from "@/lib/utils";
import { Avatar, Badge, Button, Modal, useToast } from "./ui";

const ROLE_OPTIONS: {
  value: "editor" | "reader";
  label: string;
  hint: string;
}[] = [
  {
    value: "editor",
    label: "Редактор",
    hint: "Ведёт свой лист и списки: добавляет, правит и удаляет свои тайтлы",
  },
  {
    value: "reader",
    label: "Читатель",
    hint: "Смотрит чужие листы, но ничего не меняет и не добавляет",
  },
];

export function TeamModal({
  open,
  onClose,
  users,
  pendingUsers = [],
  currentUser,
  mode,
  lastError,
  onSetRole,
  onRename,
  onDelete,
  onChangeEmail,
  joinRequests = [],
  onCleanupPending,
}: {
  open: boolean;
  onClose: () => void;
  users: User[];
  pendingUsers?: User[];
  currentUser: User;
  mode: "demo" | "cloud";
  lastError?: string | null;
  onSetRole: (
    userId: string,
    role: "editor" | "reader",
  ) => boolean | Promise<boolean>;
  onRename: (userId: string, name: string) => boolean | Promise<boolean>;
  onDelete: (userId: string) => boolean | Promise<boolean>;
  onChangeEmail?: (user: User) => void;
  joinRequests?: ListJoinRequest[];
  onCleanupPending?: () => Promise<number>;
}) {
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);

  const changeRole = async (user: User, role: "editor" | "reader") => {
    if (busyId || user.role === role) return;
    setBusyId(user.id);
    try {
      const ok = await onSetRole(user.id, role);
      if (!ok) {
        toast("Не получилось изменить роль. Попробуйте ещё раз.", "error");
        return;
      }
      toast(`${user.name} теперь ${roleLabel(role).toLowerCase()}`);
    } finally {
      setBusyId(null);
    }
  };

  const startRename = (user: User) => {
    setConfirmId(null);
    setEditingId(user.id);
    setNameDraft(user.name);
  };

  const saveName = async (user: User) => {
    const clean = nameDraft.trim();
    if (!clean || clean === user.name) {
      setEditingId(null);
      return;
    }
    setBusyId(user.id);
    try {
      const ok = await onRename(user.id, clean);
      if (!ok) {
        toast("Не получилось переименовать. Попробуйте ещё раз.", "error");
        return;
      }
      toast(`Имя изменено на «${clean}»`);
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  };

  const removeUser = async (user: User) => {
    setBusyId(user.id);
    try {
      const ok = await onDelete(user.id);
      if (!ok) {
        toast(
          lastError ??
            "Не получилось удалить пользователя. Причина — в сообщении выше.",
          "error",
        );
        return;
      }
      toast(`${user.name} удалён с полки`);
      setConfirmId(null);
    } finally {
      setBusyId(null);
    }
  };

  const cleanup = async () => {
    if (!onCleanupPending || cleaning) return;
    setCleaning(true);
    try {
      const removed = await onCleanupPending();
      toast(
        removed > 0
          ? `Удалено ${removed} непринятых аккаунтов`
          : removed === 0
            ? "Непринятых аккаунтов нет или удалить их не удалось"
            : "Готово",
        removed > 0 ? undefined : "error",
      );
    } finally {
      setCleaning(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={
        <span className="flex items-center gap-2">
          <Users className="h-4 w-4 text-accent" />
          Люди и роли
        </span>
      }
      description="Здесь можно менять роли, имена и удалять людей с полки. Все действия доступны только главному владельцу."
      footer={
        <>
          <span className="mr-auto flex items-center gap-1.5 text-[9.5px] text-faint">
            <ShieldCheck className="h-3 w-3" />
            {mode === "cloud"
              ? "Изменения сохраняются на сервере"
              : "В демо изменения действуют до перезагрузки"}
          </span>
          <Button variant="primary" size="md" onClick={onClose}>
            Готово
          </Button>
        </>
      }
    >
      <div className="space-y-2 px-5 py-4 sm:px-6">
        {pendingUsers.length > 0 && (
          <div className="rounded-xl border border-accent/30 bg-accent-soft/30 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 text-[10.5px] font-semibold text-ink">
                Ждут доступ · {pendingUsers.length}
              </p>
              {onCleanupPending && (
                <button
                  type="button"
                  disabled={cleaning}
                  onClick={() => void cleanup()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2 py-1 text-[9.5px] font-semibold text-muted transition hover:border-negative/40 hover:text-negative disabled:opacity-60"
                >
                  {cleaning ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                  Удалить непринятые
                </button>
              )}
            </div>
            <p className="mt-1 text-[9px] leading-relaxed text-faint">
              Эти люди зарегистрировались, но ещё не получили доступ. Выдайте
              роль или удалите аккаунт — он не занимает место на полке.
            </p>
            <div className="mt-2 space-y-1.5">
              {pendingUsers.map((user) => {
                const busy = busyId === user.id;
                return (
                  <div
                    key={user.id}
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5"
                  >
                    <Avatar user={user} size={24} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[10.5px] font-semibold text-ink">
                        {user.name}
                      </p>
                      <p className="truncate text-[9px] text-faint">
                        {[
                          user.username ? `@${user.username}` : "",
                          user.email ?? "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "почта не сохранена"}
                      </p>
                      {joinRequests
                        .filter(
                          (request) =>
                            request.userId === user.id &&
                            request.status === "pending",
                        )
                        .map((request) => (
                          <p
                            key={request.id}
                            className="mt-0.5 flex items-center gap-1 truncate text-[9px] text-accent"
                          >
                            <Link2 className="h-2.5 w-2.5 shrink-0" />
                            Просится в «{request.listTitle}»
                          </p>
                        ))}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {onChangeEmail && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Сменить почту ${user.name}`}
                          title="Сменить почту"
                          onClick={() => onChangeEmail(user)}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-faint transition hover:bg-surface-3 hover:text-accent disabled:opacity-60"
                        >
                          <Mail className="h-3 w-3" />
                        </button>
                      )}
                      {(
                        [
                          { value: "editor", label: "Редактор" },
                          { value: "reader", label: "Читатель" },
                        ] as const
                      ).map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          disabled={busy}
                          onClick={() => void changeRole(user, option.value)}
                          className="rounded-lg border border-line bg-surface-2 px-1.5 py-1 text-[9.5px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent disabled:opacity-60"
                        >
                          {option.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Удалить ${user.name}`}
                        onClick={() => void removeUser(user)}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-faint transition hover:bg-negative/10 hover:text-negative disabled:opacity-60"
                      >
                        {busy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <X className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {lastError && (
          <p className="flex items-start gap-1.5 rounded-lg border border-negative/30 bg-negative/5 px-2.5 py-2 text-[10px] leading-relaxed text-negative">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {lastError}
          </p>
        )}

        {users.map((user) => {
          const isOwner = user.role === "owner";
          const isMe = user.id === currentUser.id;
          const busy = busyId === user.id;
          const editing = editingId === user.id;
          const confirming = confirmId === user.id;
          return (
            <div
              key={user.id}
              className="rounded-xl border border-line bg-surface-2/40 px-3 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <Avatar user={user} size={30} />
                <div className="min-w-0 flex-1">
                  {editing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        value={nameDraft}
                        onChange={(event) => setNameDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") void saveName(user);
                          if (event.key === "Escape") setEditingId(null);
                        }}
                        maxLength={40}
                        autoFocus
                        className="field h-7 min-w-0 flex-1 px-2 text-[11.5px]"
                        aria-label={`Новое имя для ${user.name}`}
                      />
                      <button
                        type="button"
                        aria-label="Сохранить имя"
                        disabled={busy}
                        onClick={() => void saveName(user)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent transition hover:bg-accent/20 disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label="Отменить переименование"
                        disabled={busy}
                        onClick={() => setEditingId(null)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-faint transition hover:bg-surface-3 hover:text-ink disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <p className="truncate text-[11.5px] font-semibold text-ink">
                      {user.name}
                      {isMe && (
                        <span className="ml-1 text-[9.5px] font-normal text-faint">
                          (это вы)
                        </span>
                      )}
                    </p>
                  )}
                  <p className="truncate text-[9.5px] text-faint">
                    {roleLabel(user.role)}
                    {user.username ? ` · @${user.username}` : ""}
                    {user.email ? ` · ${user.email}` : ""}
                  </p>
                </div>
                {isOwner && <Badge tone="accent">Главный владелец</Badge>}
                {busy && !editing && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                )}
                {!editing && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    {onChangeEmail && (
                      <button
                        type="button"
                        aria-label={`Сменить почту ${user.name}`}
                        title="Сменить почту"
                        onClick={() => onChangeEmail(user)}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-faint transition hover:bg-surface-3 hover:text-accent"
                      >
                        <Mail className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Переименовать ${user.name}`}
                      title="Переименовать"
                      onClick={() => startRename(user)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-faint transition hover:bg-surface-3 hover:text-accent"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {!isOwner && !isMe && (
                      <button
                        type="button"
                        aria-label={`Удалить ${user.name}`}
                        title="Удалить с полки"
                        onClick={() => {
                          setEditingId(null);
                          setConfirmId(confirming ? null : user.id);
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-faint transition hover:bg-negative/10 hover:text-negative"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {confirming ? (
                <div className="mt-2 rounded-lg border border-negative/25 bg-negative/5 px-2.5 py-2">
                  <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-negative">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Удалить {user.name} с полки? Вместе с человеком удалятся
                      его тайтлы, списки и история. Вернуть можно только новым
                      приглашением.
                    </span>
                  </p>
                  <div className="mt-2 flex justify-end gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => setConfirmId(null)}
                    >
                      Отмена
                    </Button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void removeUser(user)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-negative/30 bg-negative/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-negative transition hover:bg-negative/15 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Удалить навсегда
                    </button>
                  </div>
                </div>
              ) : isOwner ? (
                <p className="mt-2 pl-[40px] text-[9.5px] leading-relaxed text-faint">
                  Владелец у полки один. Его роль не меняется — иначе полку
                  будет некому администрировать.
                </p>
              ) : isMe ? (
                <p className="mt-2 pl-[40px] text-[9.5px] leading-relaxed text-faint">
                  Свою роль изменить нельзя. Попросите главного владельца.
                </p>
              ) : (
                <>
                  <div className="mt-2 flex flex-wrap gap-1.5 pl-[40px]">
                    {ROLE_OPTIONS.map((option) => {
                      const active = user.role === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          disabled={busy}
                          onClick={() => void changeRole(user, option.value)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
                            active
                              ? "border-accent/35 bg-accent-soft text-accent"
                              : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                          )}
                        >
                          {active && <Check className="h-3 w-3" />}
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 pl-[40px] text-[9px] leading-relaxed text-faint">
                    {
                      ROLE_OPTIONS.find(
                        (option) => option.value === user.role,
                      )?.hint
                    }
                  </p>
                </>
              )}
            </div>
          );
        })}

        <p className="pt-1 text-[9px] leading-relaxed text-faint">
          Приглашать новых людей может только главный владелец. Доступ к
          конкретным спискам выдаётся отдельно — в окне «Доступ к списку» у
          нужного списка.
        </p>
      </div>
    </Modal>
  );
}
