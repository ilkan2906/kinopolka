"use client";

import { useState, type FormEvent } from "react";
import { Check, Layers3, LockKeyhole, UsersRound } from "lucide-react";
import { LIST_COLORS, LIST_EMOJIS } from "@/lib/constants";
import type { ListDef, User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar, Button, Modal } from "./ui";

export interface ListFormValues {
  title: string;
  description: string;
  color: string;
  emoji: string;
  shared: boolean;
  editors: string[];
}

export function ListModal({
  open,
  list,
  users,
  currentUserId,
  onClose,
  onSubmit,
}: {
  open: boolean;
  list?: ListDef | null;
  users: User[];
  currentUserId: string;
  onClose: () => void;
  onSubmit: (values: ListFormValues) => void;
}) {
  const [title, setTitle] = useState(list?.title ?? "");
  const [description, setDescription] = useState(list?.description ?? "");
  const [color, setColor] = useState(list?.color ?? LIST_COLORS[0]);
  const [emoji, setEmoji] = useState(list?.emoji ?? "");
  const [shared, setShared] = useState(list?.shared ?? false);
  const [editors, setEditors] = useState<string[]>(
    () => (list?.editors ?? []).filter((id) => id !== currentUserId),
  );
  const [mode, setMode] = useState<"color" | "emoji">(
    list?.emoji ? "emoji" : "color",
  );
  const [error, setError] = useState("");

  const others = users.filter((user) => user.id !== currentUserId);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("Дайте списку название.");
      return;
    }
    onSubmit({
      title: title.trim(),
      description: description.trim(),
      color,
      emoji,
      shared,
      editors: shared ? editors : [],
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={list ? "Изменить список" : "Новый список"}
      description={
        list
          ? "Название и оформление видят все, у кого есть доступ к списку."
          : "Списки — отдельные подборки внутри вашей полки: своя тема, свои тайтлы, свой доступ."
      }
      footer={
        <>
          <Button variant="ghost" size="md" onClick={onClose}>
            Отмена
          </Button>
          <Button
            variant="primary"
            size="md"
            type="submit"
            form="list-form"
          >
            {list ? "Сохранить" : "Создать список"}
          </Button>
        </>
      }
    >
      <form id="list-form" onSubmit={submit} className="space-y-4 px-5 py-4">
        <div
          className="relative overflow-hidden rounded-xl border border-line p-3.5"
          style={{
            background: `linear-gradient(135deg, color-mix(in srgb, ${color} 26%, transparent), var(--surface-2))`,
          }}
        >
          <div
            className="absolute -right-5 -top-8 h-24 w-24 rounded-full opacity-30 blur-2xl"
            style={{ background: color }}
          />
          <div className="relative flex items-center gap-2.5">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-black/15 text-[19px]"
              style={{ color }}
            >
              {emoji || <Layers3 className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12px] font-semibold text-ink">
                {title.trim() || "Название списка"}
              </p>
              <p className="truncate text-[9.5px] text-muted">
                {description.trim() || "Короткое описание"}
              </p>
            </div>
          </div>
        </div>

        <label className="block">
          <span className="label">
            Название <span className="text-negative">*</span>
          </span>
          <input
            autoFocus
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (error) setError("");
            }}
            placeholder="Например, На выходные"
            className={cn("field", error && "border-negative/60")}
            maxLength={60}
          />
          {error && (
            <span className="mt-1 block text-[10.5px] text-negative">
              {error}
            </span>
          )}
        </label>

        <label className="block">
          <span className="label">Описание</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={2}
            placeholder="Для кого и для какого настроения этот список?"
            className="field resize-none leading-relaxed"
            maxLength={140}
          />
        </label>

        <div>
          <span className="label">Кто может добавлять тайтлы</span>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setShared(false)}
              className={cn(
                "flex items-start gap-2 rounded-xl border p-2.5 text-left transition",
                !shared
                  ? "border-accent bg-accent-soft/60"
                  : "border-line bg-surface-2/40 hover:border-line-strong",
              )}
            >
              <LockKeyhole
                className={cn(
                  "mt-0.5 h-3.5 w-3.5 shrink-0",
                  shared ? "text-faint" : "text-accent",
                )}
              />
              <span>
                <span className="block text-[11px] font-semibold text-ink">
                  Личный
                </span>
                <span className="mt-0.5 block text-[9.5px] leading-relaxed text-faint">
                  Наполняете только вы. Другие могут смотреть, если открыть
                  доступ.
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShared(true)}
              className={cn(
                "flex items-start gap-2 rounded-xl border p-2.5 text-left transition",
                shared
                  ? "border-accent bg-accent-soft/60"
                  : "border-line bg-surface-2/40 hover:border-line-strong",
              )}
            >
              <UsersRound
                className={cn(
                  "mt-0.5 h-3.5 w-3.5 shrink-0",
                  shared ? "text-accent" : "text-faint",
                )}
              />
              <span>
                <span className="block text-[11px] font-semibold text-ink">
                  Совместный
                </span>
                <span className="mt-0.5 block text-[9.5px] leading-relaxed text-faint">
                  Вы и приглашённые добавляют свои тайтлы. Управлять списком
                  остаётесь вы.
                </span>
              </span>
            </button>
          </div>
        </div>

        {shared && (
          <div className="rounded-xl border border-line bg-surface-2/40 p-2.5">
            <p className="mb-2 text-[10px] font-semibold text-ink">
              Кому можно добавлять тайтлы
            </p>
            {others.length === 0 ? (
              <p className="text-[9.5px] text-faint">
                Кроме вас пока никого нет. Пригласите людей через «Люди и
                приглашения».
              </p>
            ) : (
              <div className="space-y-1">
                {others.map((user) => {
                  const active = editors.includes(user.id);
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() =>
                        setEditors((prev) =>
                          active
                            ? prev.filter((id) => id !== user.id)
                            : [...prev, user.id],
                        )
                      }
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition",
                        active
                          ? "border-accent/60 bg-accent-soft/50"
                          : "border-line bg-surface hover:border-line-strong",
                      )}
                    >
                      <Avatar user={user} size={22} />
                      <span className="min-w-0 flex-1 truncate text-[10.5px] text-ink">
                        {user.name}
                      </span>
                      <span
                        className={cn(
                          "flex h-4 w-4 items-center justify-center rounded border",
                          active
                            ? "border-accent bg-accent text-black"
                            : "border-line-strong",
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <p className="mt-2 text-[9px] leading-relaxed text-faint">
              Редактор видит весь список и добавляет только свои тайтлы. Доступ
              можно изменить позже в «Доступ к списку».
            </p>
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="label mb-0">Оформление</span>
            <div className="flex rounded-lg border border-line bg-surface-2 p-0.5">
              {(
                [
                  { value: "color", label: "Цвет" },
                  { value: "emoji", label: "Смайлик" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setMode(option.value)}
                  className={cn(
                    "rounded-md px-2 py-1 text-[10px] font-semibold transition",
                    mode === option.value
                      ? "bg-surface text-ink shadow-sm"
                      : "text-faint hover:text-ink",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {mode === "color" ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {LIST_COLORS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`Цвет ${value}`}
                  onClick={() => {
                    setColor(value);
                    setEmoji("");
                  }}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full border-2 transition",
                    !emoji && color === value
                      ? "border-ink/40"
                      : "border-transparent hover:scale-105",
                  )}
                  style={{ background: value }}
                >
                  {!emoji && color === value && (
                    <Check className="h-3.5 w-3.5 text-black/60" />
                  )}
                </button>
              ))}
              <label
                className={cn(
                  "relative flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 transition hover:scale-105",
                  !emoji && !LIST_COLORS.includes(color)
                    ? "border-ink/40"
                    : "border-line",
                )}
                title="Свой цвет — откроется палитра Windows"
                style={{
                  background: !emoji && !LIST_COLORS.includes(color)
                    ? color
                    : "conic-gradient(from 0deg, #ff5f5f, #ffd15f, #8fe36f, #5fd1c5, #6ea8fe, #b78cff, #ff5f9e, #ff5f5f)",
                }}
              >
                <input
                  type="color"
                  value={color}
                  onChange={(event) => {
                    setColor(event.target.value);
                    setEmoji("");
                  }}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  aria-label="Выбрать свой цвет"
                />
                {!emoji && !LIST_COLORS.includes(color) && (
                  <Check className="h-3.5 w-3.5 text-black/60" />
                )}
              </label>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {LIST_EMOJIS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setEmoji(emoji === value ? "" : value)}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg border text-[17px] transition",
                      emoji === value
                        ? "border-accent bg-accent-soft"
                        : "border-line bg-surface-2 hover:border-line-strong",
                    )}
                  >
                    {value}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setEmoji("")}
                  className="h-8 rounded-lg border border-line bg-surface-2 px-2 text-[9.5px] font-semibold text-faint transition hover:text-negative"
                >
                  без смайлика
                </button>
              </div>
              <label className="flex items-center gap-2">
                <input
                  value={emoji}
                  onChange={(event) => setEmoji(event.target.value.slice(0, 8))}
                  placeholder="Свой смайлик — Win + ."
                  className="field h-8 py-1 text-[12px]"
                  maxLength={8}
                />
                <span className="shrink-0 text-[9.5px] text-faint">
                  можно вставить любой
                </span>
              </label>
            </div>
          )}
        </div>

        <p className="rounded-lg border border-line bg-surface-2/50 px-2.5 py-2 text-[9.5px] leading-relaxed text-faint">
          Смайлик заменяет цветной кружок в боковой панели. Доступ к каждому
          списку настраивается отдельно — после создания откройте «Доступ» в
          меню списка или в «Кто что видит».
        </p>
      </form>
    </Modal>
  );
}
