"use client";

import { useMemo, useState } from "react";
import { Check, Send, UsersRound } from "lucide-react";
import type { Movie, User } from "@/lib/types";
import { cn, plural } from "@/lib/utils";
import { Button, Modal } from "./ui";

// Окно совета: выбираем друзей и пишем короткий комментарий. Получателю
// уходит снимок тайтла — совет не сломается, если отправитель удалит тайтл.
// Можно советовать как один тайтл, так и сразу группу выделенных.
export function RecommendModal({
  open,
  movies,
  friends,
  alreadyHad,
  onClose,
  onSend,
}: {
  open: boolean;
  movies: Movie[];
  friends: User[];
  /** id друга → названия тайтлов, которые у него уже есть. */
  alreadyHad?: Map<string, string[]>;
  onClose: () => void;
  onSend: (userIds: string[], comment: string) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [comment, setComment] = useState("");
  const recipients = useMemo(
    () => friends.filter((user) => selected.has(user.id)),
    [friends, selected],
  );
  // Если у друга уже есть все выбранные тайтлы — советовать нечего: остаётся
  // написать мнение в комментарии к карточке.
  const ownedBy = (userId: string) => alreadyHad?.get(userId) ?? [];
  const allKnown = friends.filter(
    (user) => ownedBy(user.id).length >= movies.length && movies.length > 0,
  ).length;
  const everyoneHas = friends.length > 0 && allKnown === friends.length;

  const reset = () => {
    setSelected(new Set());
    setComment("");
  };

  const close = () => {
    reset();
    onClose();
  };

  if (movies.length === 0) return null;
  const single = movies.length === 1 ? movies[0] : null;
  const titleCount = movies.length;

  return (
    <Modal
      open={open}
      onClose={close}
      title={
        titleCount === 1
          ? "Посоветовать друзьям"
          : `Посоветовать друзьям · ${titleCount} ${plural(
              titleCount,
              "тайтл",
              "тайтла",
              "тайтлов",
            )}`
      }
      description={
        titleCount === 1
          ? "Выберите, кому отправить совет. Друг увидит тайтл, ваш комментарий и сможет добавить его к себе."
          : "Выберите, кому отправить совет. Друг увидит все выбранные тайтлы, ваш комментарий и сможет добавить их к себе."
      }
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Отмена
          </Button>
          <Button
            variant="primary"
            disabled={recipients.length === 0}
            onClick={() => {
              onSend(
                recipients.map((user) => user.id),
                comment,
              );
              reset();
            }}
          >
            <Send className="h-4 w-4" />
            Отправить {recipients.length > 0 ? recipients.length : ""}
          </Button>
        </>
      }
    >
      <div className="space-y-4 px-5 py-4 sm:px-6">
        {single ? (
          <div className="flex gap-3 rounded-xl border border-line bg-surface-2/50 p-3">
            {single.posterUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- постер идёт через прокси
              <img
                src={single.posterUrl}
                alt=""
                className="h-20 w-14 shrink-0 rounded-md object-cover"
              />
            ) : (
              <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded-md bg-surface-3 text-[10px] text-faint">
                без постера
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">
                {single.title}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {[single.year || "год ?", single.country]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {single.genres.length > 0 && (
                <p className="mt-1 line-clamp-1 text-[10.5px] text-faint">
                  {single.genres.slice(0, 3).join(", ")}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-line bg-surface-2/50 p-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              Выбранные тайтлы · {titleCount}
            </p>
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {movies.map((movie) => (
                <div
                  key={movie.id}
                  className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5"
                >
                  {movie.posterUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- постер идёт через прокси
                    <img
                      src={movie.posterUrl}
                      alt=""
                      className="h-10 w-7 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-7 shrink-0 items-center justify-center rounded bg-surface-3 text-[7px] text-faint">
                      —
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-[11.5px] font-semibold text-ink">
                      {movie.title}
                    </p>
                    <p className="text-[9.5px] text-faint">
                      {[movie.year || "год ?", movie.country]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            <UsersRound className="h-3.5 w-3.5" />
            Кому отправить
          </p>
          {friends.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-[11px] text-faint">
              Пока нет участников с доступным листом — советовать некому.
            </p>
          ) : everyoneHas ? (
            <div className="rounded-xl border border-dashed border-accent/40 bg-accent-soft/40 px-3 py-4 text-center">
              <p className="text-[11.5px] font-semibold text-ink">
                У всех, кому вы можете советовать, это уже есть
              </p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
                Советовать нечего — напишите своё мнение в комментарии к
                карточке тайтла: друг увидит его в ленте и в карточке.
              </p>
            </div>
          ) : (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {friends.map((user) => {
                const active = selected.has(user.id);
                const owned = ownedBy(user.id);
                const blocked = owned.length >= movies.length && movies.length > 0;
                return (
                  <button
                    key={user.id}
                    type="button"
                    disabled={blocked}
                    title={
                      blocked
                        ? `Уже есть: ${owned.join(", ")}`
                        : undefined
                    }
                    onClick={() =>
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (next.has(user.id)) next.delete(user.id);
                        else next.add(user.id);
                        return next;
                      })
                    }
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition",
                      blocked &&
                        "cursor-not-allowed border-line/60 bg-surface-2/40 opacity-60",
                      !blocked &&
                        (active
                          ? "border-accent/50 bg-accent-soft text-ink"
                          : "border-line bg-surface-2 text-muted hover:border-line-strong"),
                    )}
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[8px] font-bold text-black/70"
                      style={{ background: user.color }}
                    >
                      {user.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] font-medium">
                        {user.name}
                      </span>
                      {blocked && (
                        <span className="block truncate text-[9.5px] text-faint">
                          уже есть: {owned.join(", ")}
                        </span>
                      )}
                    </span>
                    {active && !blocked && (
                      <Check className="h-3.5 w-3.5 text-accent" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
          <p className="mt-1.5 text-[9.5px] leading-relaxed text-faint">
            В списке только те участники, чей лист вам доступен.
          </p>
        </div>

        <label className="block">
          <span className="label">Комментарий</span>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Почему стоит посмотреть? Чем понравился?"
            className="field resize-none"
          />
          <span className="mt-1 block text-right text-[9.5px] text-faint">
            {comment.length} / 2000
          </span>
        </label>

        {recipients.length > 0 && (
          <p className="text-[10.5px] text-faint">
            Получат {recipients.length}{" "}
            {plural(recipients.length, "друг", "друга", "друзей")}.
          </p>
        )}
      </div>
    </Modal>
  );
}
