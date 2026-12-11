"use client";

import { useEffect, useState } from "react";
import { Check, Info, Loader2, Plus, Star } from "lucide-react";
import type { TmdbDetails } from "@/lib/tmdb";
import { cn, trailerEmbedUrl } from "@/lib/utils";
import { Badge, Button, Modal } from "./ui";
import { Poster, type PosterData } from "./poster";
import { PosterLightbox } from "./poster-lightbox";

// Короткая карточка тайтла из каталога или рекомендаций. Полные метаданные
// (режиссёры, актёры, серии) подтягиваются из TMDb по номеру, если он есть.
export interface PreviewSeed {
  tmdbId?: number | null;
  kind?: "movie" | "tv" | null;
  title: string;
  originalTitle?: string;
  year: number;
  type?: string;
  genres?: string[];
  country?: string;
  posterUrl: string;
  overview?: string;
  rating?: number | null;
  votes?: number;
  tags?: string[];
  reasons?: string[];
}

// Типы, у которых TMDb хранит тайтл в разделе «сериалы».
function guessKind(type?: string): "movie" | "tv" {
  return type === "series" ||
    type === "animatedSeries" ||
    type === "anime" ||
    type === "dorama"
    ? "tv"
    : "movie";
}

function typeName(type?: string) {
  switch (type) {
    case "movie":
      return "фильм";
    case "series":
      return "сериал";
    case "cartoon":
      return "мультфильм";
    case "animatedSeries":
      return "мультсериал";
    case "anime":
      return "аниме";
    case "dorama":
      return "дорама";
    default:
      return "тайтл";
  }
}

// Обёртка сбрасывает состояние загрузки при смене тайтла: key пересоздаёт
// внутренний компонент, поэтому не нужно очищать state внутри эффекта.
export function TitlePreviewModal(props: {
  seed: PreviewSeed | null;
  canAdd: boolean;
  added: boolean;
  onAdd: () => void;
  onClose: () => void;
}) {
  const { seed } = props;
  if (!seed) return null;
  const key = `${seed.kind ?? ""}:${seed.tmdbId ?? ""}:${seed.title}`;
  return <PreviewDialog key={key} {...props} seed={seed} />;
}

function PreviewDialog({
  seed,
  canAdd,
  added,
  onAdd,
  onClose,
}: {
  seed: PreviewSeed;
  canAdd: boolean;
  added: boolean;
  onAdd: () => void;
  onClose: () => void;
}) {
  const [details, setDetails] = useState<TmdbDetails | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState<PosterData | null>(null);

  useEffect(() => {
    // Вид тайтла может быть не сохранён (советы и старые записи): определяем
    // по типу, иначе подробности не загружались бы вообще.
    if (!seed.tmdbId) return;
    const kind = seed.kind ?? guessKind(seed.type);
    const controller = new AbortController();
    fetch(`/api/tmdb?kind=${kind}&id=${seed.tmdbId}`, {
      signal: controller.signal,
    })
      .then((response) => response.json())
      .then((data: { item?: TmdbDetails; error?: string }) => {
        if (data.item) setDetails(data.item);
        else setFailed(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [seed.tmdbId, seed.kind, seed.type]);

  const loading = Boolean(seed.tmdbId) && !details && !failed;

  const genres =
    details?.genres && details.genres.length > 0
      ? details.genres
      : (seed.genres ?? []);
  const country = details?.country || seed.country || "";
  const overview = details?.overview || seed.overview || "";
  const directors = details?.directors ?? [];
  const actors = (details?.actors ?? []).slice(0, 8);
  const rating = seed.rating ?? null;

  return (
    <Modal
      open={Boolean(seed)}
      onClose={onClose}
      size="lg"
      title={seed.title}
      description={`${seed.year > 0 ? `${seed.year} · ` : ""}${typeName(
        details?.type ?? seed.type,
      )}${country ? ` · ${country}` : ""}`}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-faint">
            {rating !== null && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#f5c451]/30 bg-[#f5c451]/10 px-2 py-1 font-semibold text-[#f5c451]">
                <Star className="h-3 w-3 fill-current" />
                {rating.toFixed(1)} TMDb
              </span>
            )}
            {seed.votes ? <span>{seed.votes} оценок</span> : null}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="md" onClick={onClose}>
              Закрыть
            </Button>
            {added ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-positive/25 bg-positive/10 px-3 py-2 text-[11px] font-semibold text-positive">
                <Check className="h-3.5 w-3.5" />
                Уже на полке
              </span>
            ) : (
              <Button
                variant="primary"
                size="md"
                disabled={!canAdd}
                onClick={onAdd}
              >
                <Plus className="h-4 w-4" />
                {canAdd ? "Добавить себе" : "Только просмотр"}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="grid gap-4 px-5 py-4 sm:grid-cols-[180px_1fr] sm:px-6">
        <div className="mx-auto w-full max-w-[190px] sm:mx-0">
          {/* Постер кликабельный: в карточке он маленький, а разглядеть
              детали хочется сразу. */}
          <button
            type="button"
            onClick={() =>
              setZoom({
                title: seed.title,
                type: details?.type ?? seed.type ?? "movie",
                year: seed.year,
                posterUrl: details?.posterUrl || seed.posterUrl,
              })
            }
            className="block w-full cursor-zoom-in transition hover:opacity-95"
            title="Увеличить постер"
          >
            <Poster
              movie={{
                title: seed.title,
                type: details?.type ?? seed.type ?? "movie",
                year: seed.year,
                posterUrl: details?.posterUrl || seed.posterUrl,
              }}
              variant="fill"
            />
          </button>
        </div>

        <div className="min-w-0 space-y-3">
          {seed.originalTitle && seed.originalTitle !== seed.title && (
            <p className="text-[11px] text-faint">{seed.originalTitle}</p>
          )}

          {genres.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {genres.slice(0, 8).map((genre) => (
                <span
                  key={genre}
                  className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[9.5px] font-medium text-muted"
                >
                  {genre}
                </span>
              ))}
            </div>
          )}

          {seed.reasons && seed.reasons.length > 0 && (
            <div className="rounded-xl border border-accent/20 bg-accent-soft/40 px-3 py-2">
              <p className="text-[9px] font-bold uppercase tracking-wider text-accent">
                Почему в рекомендациях
              </p>
              <ul className="mt-1 space-y-0.5">
                {seed.reasons.map((reason) => (
                  <li
                    key={reason}
                    className="text-[10.5px] leading-relaxed text-muted"
                  >
                    {reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {details || loading ? (
            <div className="space-y-2.5">
              {loading && !details && (
                <p className="inline-flex items-center gap-1.5 text-[10.5px] text-faint">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Загружаем подробности из TMDb…
                </p>
              )}
              {directors.length > 0 && (
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-faint">
                    Режиссёры
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink">
                    {directors.join(", ")}
                  </p>
                </div>
              )}
              {actors.length > 0 && (
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-faint">
                    Актёры
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink">
                    {actors.join(", ")}
                  </p>
                </div>
              )}
              {details?.durationMin ? (
                <p className="text-[10.5px] text-muted">
                  Длительность: {details.durationMin} мин
                </p>
              ) : null}
              {details?.seasonsTotal ? (
                <p className="text-[10.5px] text-muted">
                  Сезонов: {details.seasonsTotal}
                  {details.episodesTotal
                    ? ` · серий в первом: ${details.episodesTotal}`
                    : ""}
                </p>
              ) : null}
              {details?.ageRating ? (
                <Badge tone="neutral">{details.ageRating}</Badge>
              ) : null}
            </div>
          ) : failed && seed.tmdbId ? (
            <p className="inline-flex items-start gap-1.5 text-[10px] leading-relaxed text-faint">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              Подробности TMDb сейчас недоступны — основные данные карточки
              показаны выше.
            </p>
          ) : null}

          {details?.trailerKey && trailerEmbedUrl(details.trailerKey) ? (
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-faint">
                Трейлер
              </p>
              <div className="mt-1 aspect-video overflow-hidden rounded-lg border border-line bg-black">
                <iframe
                  src={trailerEmbedUrl(details.trailerKey) ?? ""}
                  title={`Трейлер «${seed.title}»`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  loading="lazy"
                  className="h-full w-full"
                />
              </div>
            </div>
          ) : null}

          {overview ? (
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-faint">
                Описание
              </p>
              <p
                className={cn(
                  "mt-1 text-[11px] leading-relaxed text-muted",
                  !details && "line-clamp-[10]",
                )}
              >
                {overview}
              </p>
            </div>
          ) : (
            <p className="text-[10.5px] text-faint">
              Описание появится после загрузки карточки из TMDb.
            </p>
          )}
        </div>
      </div>
      <PosterLightbox
        open={Boolean(zoom)}
        movie={zoom}
        onClose={() => setZoom(null)}
      />
    </Modal>
  );
}
