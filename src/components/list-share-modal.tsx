"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Layers3,
  Link2,
  Loader2,
  Lock,
  Pencil,
  ShieldCheck,
  UserRoundPlus,
} from "lucide-react";
import type { ListDef, User } from "@/lib/types";
import { cn, plural } from "@/lib/utils";
import { Avatar, Badge, Button, Modal } from "./ui";

export function ListShareModal({
  open,
  onClose,
  list,
  owner,
  users,
  currentUser,
  canManage,
  onToggleMember,
  onSetEditor,
  onShare,
  onMakePrivate,
}: {
  open: boolean;
  onClose: () => void;
  list: ListDef | null;
  owner: User;
  users: User[];
  currentUser: User;
  canManage: boolean;
  onToggleMember: (userId: string) => void;
  onSetEditor: (userId: string, canEdit: boolean) => void;
  onShare?: (listId: string) => Promise<string | null>;
  onMakePrivate?: (listId: string) => void | Promise<void>;
}) {
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmPrivate, setConfirmPrivate] = useState(false);

  useEffect(() => {
    if (!open || !list) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setCopied(false);
      setConfirmPrivate(false);
      setShareToken(list.shareToken ?? null);
      // Личный список при открытии окна остаётся личным. Ссылку создаём
      // только для уже совместного списка, чтобы «Доступ к списку» не менял
      // его тип незаметно для человека.
      if (!list.shared || !canManage || !onShare) {
        setShareBusy(false);
        return;
      }
      if (list.shareToken) {
        setShareBusy(false);
        return;
      }
      setShareBusy(true);
      void onShare(list.id)
        .then((token) => {
          if (!cancelled) setShareToken(token);
        })
        .finally(() => {
          if (!cancelled) setShareBusy(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ссылка создаётся один раз при открытии
  }, [open, list?.id, list?.shared, canManage]);

  if (!list) return null;

  const shareLink = shareToken
    ? `${
        typeof window !== "undefined" ? window.location.origin : ""
      }/?list=${shareToken}`
    : "";

  const visibleIds = new Set(users.map((user) => user.id));
  const visibleSharedWith = list.sharedWith.filter((id) => visibleIds.has(id));

  const copyLink = async () => {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const makeShared = async () => {
    if (!onShare) return;
    setShareBusy(true);
    try {
      const token = await onShare(list.id);
      setShareToken(token);
    } finally {
      setShareBusy(false);
    }
  };

  const makePrivate = async () => {
    if (!onMakePrivate) return;
    await onMakePrivate(list.id);
    setShareToken(null);
    setConfirmPrivate(false);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Доступ к списку"
      description={
        list.shared
          ? "Совместный список: приглашённые видят его и могут добавлять свои тайтлы. Управляет списком его владелец."
          : "Личный список видит только его владелец. Ссылки-приглашения у личного списка нет."
      }
      size="sm"
      footer={
        <>
          <span className="mr-auto flex items-center gap-1.5 text-[9.5px] text-faint">
            <ShieldCheck className="h-3 w-3" />
            Права на список — отдельно от листа
          </span>
          <Button variant="primary" size="md" onClick={onClose}>
            Готово
          </Button>
        </>
      }
    >
      <div className="space-y-4 px-5 py-4">
        <div
          className="relative overflow-hidden rounded-xl border border-line p-3"
          style={{
            background: `linear-gradient(135deg, color-mix(in srgb, ${list.color} 26%, transparent), var(--surface-2))`,
          }}
        >
          <div className="relative flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/15 text-[17px]"
              style={{ color: list.color }}
            >
              {list.emoji || <Layers3 className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-semibold text-ink">
                {list.title}
              </p>
              <p className="truncate text-[9.5px] text-muted">
                Владелец: {owner.name}
                {list.shared
                  ? ` · ${visibleSharedWith.length} ${plural(
                      visibleSharedWith.length,
                      "приглашённый",
                      "приглашённых",
                      "приглашённых",
                    )}`
                  : " · личный"}
              </p>
            </div>
            <Badge tone="accent">{list.shared ? "совместный" : "личный"}</Badge>
          </div>
        </div>

        {list.shared ? (
          <div className="rounded-xl border border-line bg-surface-2/50 p-3">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              <Link2 className="h-3.5 w-3.5 text-accent" />
              Ссылка-приглашение
            </p>
            {canManage ? (
              shareBusy ? (
                <p className="mt-2 flex items-center gap-1.5 text-[10px] text-faint">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Готовим ссылку…
                </p>
              ) : shareLink ? (
                <>
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      readOnly
                      value={shareLink}
                      onFocus={(event) => event.currentTarget.select()}
                      className="field min-w-0 flex-1 text-[10px]"
                      aria-label="Ссылка на список"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void copyLink()}
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-positive" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? "Готово" : "Копировать"}
                    </Button>
                  </div>
                  <p className="mt-1.5 text-[9.5px] leading-relaxed text-faint">
                    Новый человек по ссылке зарегистрируется и отправит заявку.
                    Главный владелец полки одобрит её в окне «Люди и роли» —
                    после этого человек увидит только свой лист и этот список.
                    Если доступ уже выдан, ссылка открывает список сразу.
                    Ссылку можно создать повторно — она не меняется.
                  </p>
                </>
              ) : (
                <p className="mt-2 text-[10px] text-faint">
                  Ссылку пока создать не удалось. Попробуйте закрыть и открыть
                  окно ещё раз.
                </p>
              )
            ) : (
              <p className="mt-2 text-[10px] leading-relaxed text-faint">
                Ссылку создаёт владелец списка. Вы можете добавлять тайтлы, если
                вам выдали право редактирования.
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-line bg-surface-2/50 p-3">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              <Lock className="h-3.5 w-3.5 text-accent" />
              Личный список
            </p>
            <p className="mt-2 text-[10px] leading-relaxed text-faint">
              Это личный список: его видите только вы, и ссылки-приглашения у
              него нет. Чтобы приглашать людей и добавлять их тайтлы, сделайте
              список совместным — это отдельное осознанное действие.
            </p>
            {canManage && onShare && (
              <Button
                variant="secondary"
                size="sm"
                className="mt-2.5"
                disabled={shareBusy}
                onClick={() => void makeShared()}
              >
                {shareBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserRoundPlus className="h-3.5 w-3.5" />
                )}
                Сделать совместным
              </Button>
            )}
          </div>
        )}

        {list.shared && (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              <UserRoundPlus className="h-3.5 w-3.5 text-accent" />
              Кто видит список
            </p>
            <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
              {users.map((user) => {
                const isOwner = user.id === list.ownerId;
                const isShelfOwner = user.role === "owner";
                const isEditor =
                  list.shared &&
                  list.editors.includes(user.id) &&
                  !isOwner;
                const hasAccess =
                  isOwner ||
                  isShelfOwner ||
                  list.sharedWith.includes(user.id) ||
                  isEditor;
                return (
                  <div
                    key={user.id}
                    className={cn(
                      "flex flex-wrap items-center gap-2.5 bg-surface px-3 py-2.5",
                      !hasAccess && "opacity-70",
                    )}
                  >
                    <Avatar user={user} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-semibold text-ink">
                        {user.name}
                        {isOwner && (
                          <span className="ml-1 text-[9.5px] font-normal text-faint">
                            (владелец списка)
                          </span>
                        )}
                        {user.id === currentUser.id && (
                          <span className="ml-1 text-[9.5px] font-normal text-faint">
                            (вы)
                          </span>
                        )}
                      </p>
                      <p className="text-[9.5px] text-faint">
                        {user.role === "owner"
                          ? "Владелец полки"
                          : user.role === "editor"
                            ? "Редактор"
                            : "Читатель"}
                      </p>
                    </div>
                    {isOwner || isShelfOwner ? (
                      <Badge tone="accent">Полный доступ</Badge>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!canManage}
                          onClick={() => onToggleMember(user.id)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
                            hasAccess
                              ? "border-positive/30 bg-positive/10 text-positive"
                              : "border-line bg-surface-2 text-muted hover:border-line-strong",
                          )}
                        >
                          {hasAccess && <Check className="h-3 w-3" />}
                          {hasAccess ? "Видит" : "Нет доступа"}
                        </button>
                        {list.shared && hasAccess && (
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={() => onSetEditor(user.id, !isEditor)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
                              isEditor
                                ? "border-accent/40 bg-accent-soft text-accent"
                                : "border-line bg-surface-2 text-muted hover:border-line-strong",
                            )}
                          >
                            <Pencil className="h-3 w-3" />
                            {isEditor ? "Добавляет" : "Только смотрит"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {list.shared && canManage && onMakePrivate && (
          <div className="rounded-lg border border-line bg-surface-2/50 px-2.5 py-2">
            {confirmPrivate ? (
              <div className="flex flex-wrap items-center gap-2 text-[9.5px] leading-relaxed text-muted">
                <span>
                  Вернуть список в личный? Приглашённые потеряют доступ, ссылка
                  перестанет работать.
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void makePrivate()}
                >
                  Да, сделать личным
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmPrivate(false)}
                >
                  Отмена
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmPrivate(true)}
                className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-faint transition hover:text-ink"
              >
                <Lock className="h-3 w-3" />
                Вернуть в личный список
              </button>
            )}
          </div>
        )}

        <p className="rounded-lg border border-line bg-surface-2/50 px-2.5 py-2 text-[9.5px] leading-relaxed text-faint">
          {list.shared
            ? "Тайтлы друзей видны всем участникам полки по правам листа. Здесь решается, кто открывает сам список и кто может добавлять в него свои тайтлы."
            : "Личный список не показывается другим людям и не участвует в общих приглашениях."}
        </p>
      </div>
    </Modal>
  );
}
