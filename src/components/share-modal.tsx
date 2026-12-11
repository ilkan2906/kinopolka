"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  LockKeyhole,
  Share2,
  ShieldCheck,
  Trash2,
  UserRoundPlus,
  UsersRound,
} from "lucide-react";
import type { InviteRow } from "@/lib/store-types";
import type { SheetGrant, User } from "@/lib/types";
import { cn, plural } from "@/lib/utils";
import { Avatar, Badge, Button, Modal, useToast } from "./ui";

type AccessChoice = "none" | "index" | "view";

const ACCESS_OPTIONS: {
  value: AccessChoice;
  label: string;
  hint: string;
}[] = [
  {
    value: "none",
    label: "Скрыт лист",
    hint: "Человек остаётся на полке, но не видит ни вашего листа в списке, ни тайтлов",
  },
  {
    value: "index",
    label: "Только лист",
    hint: "Видно название листа в списке, но тайтлы закрыты",
  },
  {
    value: "view",
    label: "Лист и тайтлы",
    hint: "Человек видит названия, оценки и все тайтлы листа",
  },
];

function grantChoice(grant: SheetGrant | undefined): AccessChoice {
  if (grant?.view) return "view";
  if (grant?.index) return "index";
  return "none";
}

function choiceGrant(choice: AccessChoice): Partial<SheetGrant> {
  // Явный выбор доступа снимает «скрытого человека».
  if (choice === "view") return { index: true, view: true, hidden: false };
  if (choice === "index") return { index: true, view: false, hidden: false };
  return { index: false, view: false, hidden: false };
}

export function ShareModal({
  open,
  onClose,
  sheetOwner,
  sheetTitle,
  viewer,
  inviteLink,
  grants,
  users,
  canManage,
  onChangeGrant,
  mode = "demo",
  canInvite,
  invites = [],
  createInvite,
  removeInvite,
}: {
  open: boolean;
  onClose: () => void;
  sheetOwner: User;
  sheetTitle: string;
  viewer: User;
  inviteLink: string;
  grants: Record<string, SheetGrant>;
  users: User[];
  canManage: boolean;
  onChangeGrant: (userId: string, patch: Partial<SheetGrant>) => void;
  mode?: "demo" | "cloud";
  canInvite: boolean;
  invites?: InviteRow[];
  createInvite?: (
    role: "editor" | "reader",
    sheetOwnerId: string,
  ) => Promise<string | null>;
  removeInvite?: (id: string) => Promise<void>;
}) {
  const toast = useToast();
  const [inviteRole, setInviteRole] = useState<"editor" | "reader">("editor");
  const [busy, setBusy] = useState(false);
  const [freshLink, setFreshLink] = useState("");

  const copyText = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(message);
    } catch {
      const area = document.createElement("textarea");
      area.value = value;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
      toast(message);
    }
  };

  const makeInvite = async () => {
    if (!createInvite) return;
    setBusy(true);
    try {
      const link = await createInvite(inviteRole, sheetOwner.id);
      if (!link) {
        toast("Не получилось создать приглашение", "error");
        return;
      }
      setFreshLink(link);
      await copyText(link, "Ссылка-приглашение скопирована");
    } finally {
      setBusy(false);
    }
  };

  const sheetInvites = invites.filter(
    (invite) => invite.sheet_owner_id === sheetOwner.id && !invite.used_by,
  );
  const others = users.filter(
    (user) => user.id !== sheetOwner.id && user.id !== viewer.id,
  );
  const showAccessList = canManage || viewer.id === sheetOwner.id;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Доступ к листу"
      description="Тайтлы и даже сам лист видны только тем, кому вы разрешили. Настраивает доступ главный владелец полки."
      size="md"
      footer={
        <>
          <span className="mr-auto flex items-center gap-1.5 text-[9.5px] text-faint">
            <ShieldCheck className="h-3 w-3" />
            {mode === "cloud"
              ? "Права проверяются на сервере Supabase"
              : "В демо доступ сохраняется в этом браузере"}
          </span>
          <Button variant="primary" size="md" onClick={onClose}>
            Готово
          </Button>
        </>
      }
    >
      <div className="space-y-4 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3 rounded-xl border border-accent/20 bg-accent-soft/40 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-surface text-accent">
            <Share2 className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-ink">
              {sheetTitle}
            </p>
            <p className="mt-0.5 text-[10px] text-muted">
              {users.length}{" "}
              {plural(users.length, "участник", "участника", "участников")} на
              полке · доступ выдаёт главный владелец
            </p>
          </div>
          <Badge tone="accent" className="ml-auto shrink-0">
            личный лист
          </Badge>
        </div>

        <section className="rounded-xl border border-line bg-surface-2/40 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              <UsersRound className="h-3.5 w-3.5 text-accent" />
              Кто видит лист
            </p>
            {canManage ? (
              <Badge tone="positive">настраиваете вы</Badge>
            ) : (
              <Badge tone="neutral">только просмотр</Badge>
            )}
          </div>

          {!showAccessList ? (
            <p className="rounded-lg border border-dashed border-line bg-surface px-2.5 py-2.5 text-[10px] leading-relaxed text-faint">
              Кто видит этот лист, решает главный владелец полки. Если вам нужен
              доступ — попросите его.
            </p>
          ) : (
            <div className="space-y-1.5">
              {others.length === 0 && (
                <p className="px-1 py-2 text-[10.5px] text-faint">
                  На полке пока только вы.
                </p>
              )}
              {others.map((user) => {
                const choice = grantChoice(grants[user.id]);
                const hidden = Boolean(grants[user.id]?.hidden);
                const noAccess = choice === "none";
                return (
                  <div
                    key={user.id}
                    className="rounded-lg border border-line bg-surface px-2.5 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <Avatar user={user} size={24} />
                      <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-ink">
                        {user.name}
                      </span>
                      <span
                        className={cn(
                          "flex shrink-0 items-center gap-1 text-[9px] font-semibold",
                          hidden
                            ? "text-negative"
                            : noAccess
                              ? "text-faint"
                              : "text-positive",
                        )}
                      >
                        {hidden || noAccess ? (
                          <EyeOff className="h-3 w-3" />
                        ) : (
                          <Eye className="h-3 w-3" />
                        )}
                        {hidden
                          ? "скрыт целиком"
                          : ACCESS_OPTIONS.find(
                              (option) => option.value === choice,
                            )?.label}
                      </span>
                    </div>

                    {canManage && (
                      <>
                        <div className="mt-1.5 flex flex-wrap gap-1 pl-[32px]">
                          {ACCESS_OPTIONS.map((option) => {
                            const active = !hidden && choice === option.value;
                            return (
                              <button
                                key={option.value}
                                type="button"
                                title={option.hint}
                                aria-pressed={active}
                                onClick={() =>
                                  onChangeGrant(
                                    user.id,
                                    choiceGrant(option.value),
                                  )
                                }
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[9.5px] font-semibold transition",
                                  active
                                    ? "border-accent/35 bg-accent-soft text-accent"
                                    : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink",
                                  hidden && "opacity-50",
                                )}
                              >
                                {active && <Check className="h-2.5 w-2.5" />}
                                {option.label}
                              </button>
                            );
                          })}
                        </div>
                        <label className="mt-1.5 flex cursor-pointer items-start gap-1.5 pl-[32px]">
                          <input
                            type="checkbox"
                            checked={hidden}
                            onChange={(event) =>
                              onChangeGrant(user.id, {
                                hidden: event.target.checked,
                                ...(event.target.checked
                                  ? { index: false, view: false }
                                  : {}),
                              })
                            }
                            className="mt-0.5 h-3 w-3 cursor-pointer accent-[var(--accent)]"
                          />
                          <span className="text-[9px] leading-relaxed text-faint">
                            Скрыть владельца листа целиком — его не видно в
                            участниках, списках и ленте активности
                          </span>
                        </label>
                      </>
                    )}
                  </div>
                );
              })}
              <p className="px-1 pt-0.5 text-[9px] leading-relaxed text-faint">
                Три уровня действуют по отдельности: «Скрыт лист» убирает ваш
                лист и тайтлы, «Только лист» показывает название без содержимого,
                «Лист и тайтлы» открывает всё. «Скрыть человека целиком» убирает
                его из участников, чужих списков и ленты.
              </p>
            </div>
          )}
        </section>

        {!canManage && viewer.id === sheetOwner.id && (
          <p className="rounded-xl border border-dashed border-line bg-surface-2/40 px-3 py-2.5 text-[9.5px] leading-relaxed text-faint">
            Менять этот список может только главный владелец полки. Вы видите,
            кому открыт ваш лист, но не можете выдать доступ сами.
          </p>
        )}

        {canInvite ? (
          mode === "cloud" && createInvite ? (
            <section className="rounded-xl border border-line bg-surface-2/50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                  <KeyRound className="h-3.5 w-3.5 text-accent" />
                  Пригласить друга
                </p>
                <Badge tone="positive">только владелец</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { value: "editor", label: "Редактор" },
                    { value: "reader", label: "Читатель" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setInviteRole(option.value)}
                    className={cn(
                      "rounded-lg border px-2 py-1 text-[10px] font-semibold transition",
                      inviteRole === option.value
                        ? "border-accent/30 bg-accent-soft text-accent"
                        : "border-line bg-surface text-muted hover:border-line-strong",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
                <Button
                  variant="primary"
                  size="sm"
                  className="ml-auto"
                  disabled={busy}
                  onClick={() => void makeInvite()}
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserRoundPlus className="h-3.5 w-3.5" />
                  )}
                  Создать ссылку
                </Button>
              </div>
              <p className="mt-1.5 text-[9px] leading-relaxed text-faint">
                Друг зарегистрируется по ссылке и сразу получит доступ к полке.
                Редактор сможет вести свой лист, читатель — только смотреть.
              </p>

              {freshLink && (
                <div className="mt-2 flex gap-1.5">
                  <input
                    readOnly
                    value={freshLink}
                    onFocus={(event) => event.target.select()}
                    className="field min-w-0 flex-1 font-mono text-[9.5px]"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      void copyText(freshLink, "Ссылка скопирована")
                    }
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}

              {sheetInvites.length > 0 && (
                <div className="mt-2 space-y-1">
                  {sheetInvites.map((invite) => (
                    <div
                      key={invite.id}
                      className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5"
                    >
                      <span className="font-mono text-[9.5px] text-muted">
                        {invite.code}
                      </span>
                      <Badge tone="neutral" className="ml-auto">
                        {invite.role === "editor" ? "редактор" : "читатель"}
                      </Badge>
                      <button
                        type="button"
                        aria-label="Отозвать приглашение"
                        className="text-faint transition hover:text-negative"
                        onClick={() => void removeInvite?.(invite.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <section className="rounded-xl border border-line bg-surface-2/50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                  <Link2 className="h-3.5 w-3.5 text-accent" />
                  Ссылка-приглашение
                </p>
                <Badge tone="neutral">демо</Badge>
              </div>
              <div className="flex gap-1.5">
                <input
                  readOnly
                  value={inviteLink}
                  onFocus={(event) => event.target.select()}
                  className="field min-w-0 flex-1 font-mono text-[9.5px]"
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    void copyText(
                      inviteLink,
                      "Ссылка-приглашение скопирована (демо)",
                    )
                  }
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Копировать</span>
                </Button>
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-[9px] leading-relaxed text-faint">
                <LockKeyhole className="h-3 w-3 shrink-0" />
                Приглашать новых людей может только главный владелец полки.
              </div>
            </section>
          )
        ) : (
          <section className="rounded-xl border border-dashed border-line bg-surface-2/40 p-3">
            <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-ink">
              <LockKeyhole className="h-3.5 w-3.5 text-faint" />
              Приглашать новых людей может только главный владелец
            </p>
            <p className="mt-1 text-[9.5px] leading-relaxed text-faint">
              Если хотите позвать друга — попросите владельца полки создать
              ссылку-приглашение.
            </p>
          </section>
        )}

        <div className="rounded-xl border border-dashed border-line p-3 text-[10px] leading-relaxed text-faint">
          На полке только один главный владелец. Он видит все листы, может менять
          роли, удалять участников и настраивать, кто видит чужой лист. Чужие
          листы по умолчанию скрыты целиком.
        </div>
      </div>
    </Modal>
  );
}
