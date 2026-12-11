"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Clock3,
  Inbox,
  Maximize2,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type { Recommendation, User } from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";
import { Button, Modal } from "./ui";
import { TitlePreviewModal, type PreviewSeed } from "./title-preview";
import { PosterLightbox } from "./poster-lightbox";
import type { PosterData } from "./poster";
import { PushBell } from "./push-bell";

// Совет хранит снимок тайтла, поэтому карточку можно показать даже если
// отправитель уже удалил его у себя. Метрики TMDb подтянутся по tmdbId.
function seedOf(item: Recommendation): PreviewSeed {
  return {
    tmdbId: item.tmdbId,
    kind: item.tmdbKind ?? null,
    title: item.title,
    originalTitle: item.originalTitle,
    year: item.year,
    type: item.type,
    genres: item.genres,
    country: item.country,
    posterUrl: item.posterUrl,
    overview: item.overview,
  };
}

const STATUS_LABEL: Record<Recommendation["status"], string> = {
  new: "ждёт ответа",
  kept: "оставлено",
  added: "добавлено себе",
  declined: "отклонено",
};

const STATUS_TONE: Record<Recommendation["status"], string> = {
  new: "border-accent/30 bg-accent-soft text-accent",
  kept: "border-line bg-surface-2 text-muted",
  added: "border-positive/30 bg-positive/10 text-positive",
  declined: "border-negative/30 bg-negative/10 text-negative",
};

type Filter = "new" | "all";
type Tab = "incoming" | "outgoing";

function fullDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function RecommendationsInbox({
  open,
  items,
  outgoing,
  users,
  canAdd,
  isOnShelf,
  currentUserId,
  onClose,
  onRespond,
  onAdd,
  onDelete,
  onCancel,
}: {
  open: boolean;
  items: Recommendation[];
  outgoing: Recommendation[];
  users: User[];
  canAdd: boolean;
  /** Есть ли тайтл из совета уже в своём листе. */
  isOnShelf: (item: Recommendation) => boolean;
  /** Кому включать уведомления. */
  currentUserId: string;
  onClose: () => void;
  onRespond: (id: string, status: "kept" | "declined") => void;
  onAdd: (item: Recommendation) => void;
  onDelete: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("incoming");
  const [filter, setFilter] = useState<Filter>("new");
  const [preview, setPreview] = useState<Recommendation | null>(null);
  const [zoom, setZoom] = useState<PosterData | null>(null);
  const newCount = items.filter((item) => item.status === "new").length;
  const shown = useMemo(() => {
    const sorted = [...items].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    return filter === "new"
      ? sorted.filter((item) => item.status === "new")
      : sorted;
  }, [items, filter]);
  const shownOutgoing = useMemo(
    () =>
      [...outgoing].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [outgoing],
  );

  return (
    <>
    <Modal
      open={open}
      onClose={onClose}
      title="Советы друзьям"
      description="Здесь собраны советы, которые вам отправили, и советы, которые вы отправили друзьям."
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Закрыть
        </Button>
      }
    >
      <div className="space-y-3 px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line pb-2">
          <button
            type="button"
            onClick={() => setTab("incoming")}
            className={cn(
              "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition",
              tab === "incoming"
                ? "bg-accent-soft text-accent"
                : "text-muted hover:bg-surface-2",
            )}
          >
            <Inbox className="mr-1 inline h-3 w-3" />
            Входящие
            {newCount > 0 ? ` (${newCount})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setTab("outgoing")}
            className={cn(
              "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition",
              tab === "outgoing"
                ? "bg-accent-soft text-accent"
                : "text-muted hover:bg-surface-2",
            )}
          >
            <Send className="mr-1 inline h-3 w-3" />
            Отправленные
            {shownOutgoing.length > 0 ? ` (${shownOutgoing.length})` : ""}
          </button>
        </div>

        <PushBell userId={currentUserId} />

        {tab === "incoming" && (
          <>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilter("new")}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition",
                  filter === "new"
                    ? "bg-accent-soft text-accent"
                    : "text-muted hover:bg-surface-2",
                )}
              >
                Новые {newCount > 0 ? `(${newCount})` : ""}
              </button>
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition",
                  filter === "all"
                    ? "bg-accent-soft text-accent"
                    : "text-muted hover:bg-surface-2",
                )}
              >
                Все ({items.length})
              </button>
            </div>

            {shown.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-10 text-center">
                <Inbox className="h-6 w-6 text-faint" />
                <p className="text-[11.5px] font-medium text-muted">
                  {filter === "new"
                    ? "Новых советов нет"
                    : "Вам пока ничего не советовали"}
                </p>
                <p className="max-w-sm text-[10.5px] text-faint">
                  Откройте карточку тайтла на своей полке и нажмите
                  «Посоветовать».
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {shown.map((item) => {
                  const from = users.find((user) => user.id === item.fromUserId);
                  const isNew = item.status === "new";
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-line bg-surface p-3"
                    >
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setZoom({
                              title: item.title,
                              type: item.type,
                              year: item.year,
                              posterUrl: item.posterUrl,
                            })
                          }
                          className="shrink-0 cursor-zoom-in transition hover:opacity-90"
                          title="Увеличить постер"
                        >
                          {item.posterUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- постер идёт через прокси
                            <img
                              src={item.posterUrl}
                              alt=""
                              className="h-20 w-14 rounded-md object-cover"
                            />
                          ) : (
                            <span className="flex h-20 w-14 items-center justify-center rounded-md bg-surface-3 text-[9px] text-faint">
                              нет постера
                            </span>
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="min-w-0 truncate text-[12.5px] font-semibold text-ink">
                              {item.title}
                            </p>
                            <span
                              className={cn(
                                "shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold",
                                STATUS_TONE[item.status],
                              )}
                            >
                              {STATUS_LABEL[item.status]}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10.5px] text-faint">
                            {[item.year || "год ?", item.country]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px] text-muted">
                            <Send className="h-3 w-3 text-accent" />
                            {from ? (
                              <>
                                от{" "}
                                <strong className="font-semibold text-ink">
                                  {from.name}
                                </strong>
                              </>
                            ) : (
                              "от участника"
                            )}
                            <span className="text-line-strong">·</span>
                            <Clock3 className="h-3 w-3" />
                            <span title={fullDate(item.createdAt)}>
                              {relativeTime(item.createdAt)}
                            </span>
                          </p>
                          {item.comment && (
                            <p className="mt-1.5 rounded-lg border border-line bg-surface-2/60 px-2 py-1.5 text-[10.5px] leading-relaxed text-muted">
                              «{item.comment}»
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {isNew ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setPreview(item)}
                              title="Открыть карточку тайтла, чтобы решить"
                            >
                              <Maximize2 className="h-3.5 w-3.5" />
                              Карточка
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={!canAdd}
                              onClick={() => onAdd(item)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Добавить себе
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => onRespond(item.id, "kept")}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Оставить
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-negative hover:bg-negative/10 hover:text-negative"
                              onClick={() => onRespond(item.id, "declined")}
                            >
                              <X className="h-3.5 w-3.5" />
                              Отклонить
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setPreview(item)}
                            >
                              <Maximize2 className="h-3.5 w-3.5" />
                              Карточка
                            </Button>
                            {!canAdd ? null : (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => onAdd(item)}
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Добавить себе
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="ml-auto text-faint hover:bg-negative/10 hover:text-negative"
                              onClick={() => onDelete(item.id)}
                              title="Удалить совет"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Удалить
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === "outgoing" && (
          <>
            {shownOutgoing.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-10 text-center">
                <Send className="h-6 w-6 text-faint" />
                <p className="text-[11.5px] font-medium text-muted">
                  Вы пока не отправляли советы
                </p>
                <p className="max-w-sm text-[10.5px] text-faint">
                  Выделите тайтлы в таблице или откройте карточку и нажмите
                  «Посоветовать».
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {shownOutgoing.map((item) => {
                  const to = users.find((user) => user.id === item.toUserId);
                  const canCancel = item.status !== "added";
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-line bg-surface p-3"
                    >
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setZoom({
                              title: item.title,
                              type: item.type,
                              year: item.year,
                              posterUrl: item.posterUrl,
                            })
                          }
                          className="shrink-0 cursor-zoom-in transition hover:opacity-90"
                          title="Увеличить постер"
                        >
                          {item.posterUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- постер идёт через прокси
                            <img
                              src={item.posterUrl}
                              alt=""
                              className="h-20 w-14 rounded-md object-cover"
                            />
                          ) : (
                            <span className="flex h-20 w-14 items-center justify-center rounded-md bg-surface-3 text-[9px] text-faint">
                              нет постера
                            </span>
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="min-w-0 truncate text-[12.5px] font-semibold text-ink">
                              {item.title}
                            </p>
                            <span
                              className={cn(
                                "shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold",
                                STATUS_TONE[item.status],
                              )}
                            >
                              {STATUS_LABEL[item.status]}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10.5px] text-faint">
                            {[item.year || "год ?", item.country]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px] text-muted">
                            <Send className="h-3 w-3 text-accent" />
                            кому:{" "}
                            <strong className="font-semibold text-ink">
                              {to?.name ?? "участнику"}
                            </strong>
                            <span className="text-line-strong">·</span>
                            <Clock3 className="h-3 w-3" />
                            <span title={fullDate(item.createdAt)}>
                              {relativeTime(item.createdAt)}
                            </span>
                          </p>
                          {item.comment && (
                            <p className="mt-1.5 rounded-lg border border-line bg-surface-2/60 px-2 py-1.5 text-[10.5px] leading-relaxed text-muted">
                              «{item.comment}»
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] text-faint">
                          {item.respondedAt
                            ? `Ответ: ${fullDate(item.respondedAt)}`
                            : `Отправлено: ${fullDate(item.createdAt)}`}
                        </span>
                        {canCancel ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="ml-auto text-negative hover:bg-negative/10 hover:text-negative"
                            onClick={() => onCancel(item.id)}
                            title="Отменить совет — он исчезнет у вас и у получателя"
                          >
                            <X className="h-3.5 w-3.5" />
                            Отменить совет
                          </Button>
                        ) : (
                          <span className="ml-auto text-[10px] text-positive">
                            Получатель добавил тайтл
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>

      {/* Карточка открывается поверх списка советов: можно посмотреть
          описание и рейтинг и тут же принять решение. */}
      <TitlePreviewModal
        seed={preview ? seedOf(preview) : null}
        canAdd={canAdd}
        added={preview ? isOnShelf(preview) : false}
        onAdd={() => {
          if (preview) {
            onAdd(preview);
            setPreview(null);
          }
        }}
        onClose={() => setPreview(null)}
      />
      <PosterLightbox
        open={Boolean(zoom)}
        movie={zoom}
        onClose={() => setZoom(null)}
      />
    </>
  );
}
