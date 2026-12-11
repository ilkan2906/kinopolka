"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ExternalLink,
  Loader2,
  Play,
  Search,
  ShieldCheck,
  Tv,
} from "lucide-react";
import type { Movie } from "@/lib/types";
import { cn, plural } from "@/lib/utils";
import { Badge, Button, Modal } from "./ui";

interface Provider {
  name: string;
  type: string;
}

// Окно «Где смотреть». Официальные сервисы берём из TMDb (данные JustWatch),
// а для открытого поиска даём готовые запросы в Яндекс и на популярные
// площадки. Мы не парсим чужие сайты и не храним ссылки на пиратские копии:
// поисковик сам покажет актуальный адрес, даже если старый заблокирован.
export function WatchModal({
  open,
  movie,
  onClose,
}: {
  open: boolean;
  movie: Movie | null;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [link, setLink] = useState("");
  const [error, setError] = useState("");

  const kind = useMemo<"movie" | "tv">(() => {
    if (!movie) return "movie";
    if (movie.tmdbKind === "movie" || movie.tmdbKind === "tv") {
      return movie.tmdbKind;
    }
    return movie.seasonsTotal || movie.episodesTotal ? "tv" : "movie";
  }, [movie]);

  /* eslint-disable react-hooks/set-state-in-effect -- сбрасываем прошлый результат при открытии окна */
  useEffect(() => {
    if (!open || !movie) return;
    setProviders([]);
    setLink("");
    setError("");
    if (!movie.tmdbId) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/tmdb?watch=1&kind=${kind}&id=${movie.tmdbId}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error ?? "TMDb недоступен");
        if (cancelled) return;
        setProviders(Array.isArray(data.providers) ? data.providers : []);
        setLink(typeof data.link === "string" ? data.link : "");
      })
      .catch((event) => {
        if (!cancelled) {
          setError(
            event instanceof Error ? event.message : "Не удалось получить данные",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, movie, kind]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!movie) return null;

  const query = `${movie.title} ${movie.year || ""}`.trim();
  const encoded = encodeURIComponent(query);
  const searches = [
    {
      label: "Яндекс — найти, где смотреть",
      hint: "Ищет по всем сайтам и показывает актуальные адреса",
      href: `https://yandex.ru/search/?text=${encodeURIComponent(
        `${query} смотреть онлайн бесплатно`,
      )}`,
      icon: Search,
    },
    {
      label: "Google — найти, где смотреть",
      hint: "Полезно, если Яндекс не нашёл",
      href: `https://www.google.com/search?q=${encodeURIComponent(
        `${query} смотреть онлайн`,
      )}`,
      icon: Search,
    },
    {
      label: "Кинопоиск",
      hint: "Официальный каталог и ссылки на сервисы",
      href: `https://www.kinopoisk.ru/index.php?kp_query=${encoded}`,
      icon: Play,
    },
    {
      label: "Lordfilm — поиск через Яндекс",
      hint: "Домен часто меняется, поэтому ищем актуальный адрес",
      href: `https://yandex.ru/search/?text=${encodeURIComponent(
        `lordfilm ${query} смотреть`,
      )}`,
      icon: Tv,
    },
    {
      label: "HDrezka — поиск через Яндекс",
      hint: "Если прямой адрес не открывается",
      href: `https://yandex.ru/search/?text=${encodeURIComponent(
        `rezka ${query} смотреть`,
      )}`,
      icon: Tv,
    },
    {
      label: "Kino.pub — поиск через Яндекс",
      hint: "Онлайн-кинотеатр по подписке",
      href: `https://yandex.ru/search/?text=${encodeURIComponent(
        `kino.pub ${query}`,
      )}`,
      icon: Tv,
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`Где смотреть «${movie.title}»`}
      description="Сначала проверяем официальные сервисы. Если тайтла там нет — ниже есть готовые поисковые запросы: они находят актуальные адреса даже при блокировках."
    >
      <div className="space-y-4 px-5 py-4 sm:px-6">
        <section>
          <div className="mb-2 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-positive" />
            <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              Официально доступно
            </h3>
            {providers.length > 0 && (
              <Badge tone="positive">{providers.length}</Badge>
            )}
          </div>

          {loading ? (
            <p className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/40 px-3 py-3 text-[11.5px] text-faint">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Проверяем сервисы…
            </p>
          ) : providers.length > 0 ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {providers.map((provider) => (
                  <span
                    key={`${provider.name}-${provider.type}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-positive/20 bg-positive/10 px-2.5 py-1.5 text-[11px] font-semibold text-positive"
                  >
                    {provider.name}
                    <span className="text-[9px] font-normal opacity-75">
                      {provider.type}
                    </span>
                  </span>
                ))}
              </div>
              {link && (
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-accent hover:underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  Открыть на JustWatch
                </a>
              )}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-line bg-surface-2/30 px-3 py-3 text-[11px] leading-relaxed text-faint">
              {movie.tmdbId
                ? "В официальных сервисах для вашего региона тайтл не найден. Можно воспользоваться поиском ниже."
                : "У тайтла нет привязки к TMDb, поэтому официальные сервисы не проверить. Привяжите тайтл или воспользуйтесь поиском ниже."}
            </p>
          )}
          {error && (
            <p className="mt-1.5 text-[10px] text-negative">{error}</p>
          )}
        </section>

        <section>
          <div className="mb-2 flex items-center gap-2">
            <Search className="h-4 w-4 text-accent" />
            <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              Найти в интернете
            </h3>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {searches.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    "group flex items-start gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 transition",
                    "hover:border-accent/40 hover:bg-accent-soft/20",
                  )}
                >
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11.5px] font-semibold text-ink">
                      {item.label}
                    </span>
                    <span className="mt-0.5 block text-[9.5px] leading-relaxed text-faint">
                      {item.hint}
                    </span>
                  </span>
                  <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-faint transition group-hover:text-accent" />
                </a>
              );
            })}
          </div>
          <p className="mt-2 text-[9.5px] leading-relaxed text-faint">
            Ссылки открываются в новой вкладке. Если сайт заблокирован,
            попробуйте поиск Яндекса — он покажет зеркало или другой сервис.
            Мы не храним и не раздаём сами видеофайлы.
          </p>
        </section>

        <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
          <span className="text-[9.5px] text-faint">
            {providers.length > 0
              ? `${providers.length} ${plural(
                  providers.length,
                  "официальный сервис",
                  "официальных сервиса",
                  "официальных сервисов",
                )}`
              : "Официальных сервисов не найдено"}
          </span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Закрыть
          </Button>
        </div>
      </div>
    </Modal>
  );
}
