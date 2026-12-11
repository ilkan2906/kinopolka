"use client";

import { createContext, useContext, useState } from "react";
import { cn, hashString, typeLabel } from "@/lib/utils";
import type { MediaType, TypeDef } from "@/lib/types";

// Настройка «Показывать постеры» прокидывается через контекст, чтобы не
// тащить проп через таблицу, карточки, статистику и коллекции.
export const PosterSettingsContext = createContext(true);

export type PosterVariant = "xs" | "sm" | "md" | "lg" | "xl" | "fill";

const sizeClasses: Record<PosterVariant, string> = {
  xs: "h-11 w-8 rounded",
  sm: "h-[58px] w-[42px] rounded-md",
  md: "h-[72px] w-[52px] rounded-md",
  lg: "h-[94px] w-[66px] rounded-lg",
  xl: "h-[220px] w-[156px] rounded-xl",
  fill: "aspect-[2/3] w-full rounded-lg",
};

const titleSizes: Record<PosterVariant, string> = {
  xs: "text-[8px]",
  sm: "text-[7px]",
  md: "text-[9px]",
  lg: "text-[10.5px]",
  xl: "text-[15px]",
  fill: "text-[12px]",
};

const palettes = [
  { top: "#24345a", bottom: "#0b1222", glow: "#5b7cfa", ink: "#eaf0ff" },
  { top: "#4a2230", bottom: "#180b10", glow: "#e36d7a", ink: "#fbe9ec" },
  { top: "#223a2b", bottom: "#0c1711", glow: "#78c99a", ink: "#eaf6ee" },
  { top: "#3c2b1c", bottom: "#160f09", glow: "#e8b45a", ink: "#fbf1df" },
  { top: "#2c2447", bottom: "#110c1e", glow: "#9b8cff", ink: "#f0ecff" },
  { top: "#19363b", bottom: "#081618", glow: "#5fd1c5", ink: "#e4f7f5" },
  { top: "#3a2b1a", bottom: "#181007", glow: "#f29f67", ink: "#fdf0e4" },
];

const shortTypes: Record<string, string> = {
  movie: "фильм",
  series: "сериал",
  cartoon: "мульт",
  animatedSeries: "мультсериал",
  anime: "аниме",
  dorama: "дорама",
  other: "другое",
};

export interface PosterData {
  title: string;
  type: MediaType;
  year: number;
  posterUrl?: string;
}

export function Poster({
  movie,
  variant = "md",
  className,
  customTypes = [],
  onZoom,
}: {
  movie: PosterData;
  variant?: PosterVariant;
  className?: string;
  customTypes?: TypeDef[];
  onZoom?: () => void;
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const showPosters = useContext(PosterSettingsContext);
  const broken = brokenUrl === movie.posterUrl;

  const hash = hashString(movie.title || "кино");
  const palette = palettes[hash % palettes.length];
  const initial = (movie.title || "?").trim().charAt(0).toUpperCase();
  const angle = 120 + (hash % 5) * 12;
  const big = variant === "xl" || variant === "lg" || variant === "fill";
  const short = shortTypes[movie.type] ?? typeLabel(movie.type, customTypes);

  if (movie.posterUrl && !broken && showPosters) {
    return (
      <div
        className={cn(
          "poster",
          sizeClasses[variant],
          onZoom && "cursor-zoom-in",
          className,
        )}
        onClick={
          onZoom
            ? (event) => {
                event.stopPropagation();
                onZoom();
              }
            : undefined
        }
        title={onZoom ? "Увеличить постер" : undefined}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={movie.posterUrl}
          alt={`Постер «${movie.title}»`}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
          onError={() => setBrokenUrl(movie.posterUrl ?? null)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "poster",
        sizeClasses[variant],
        onZoom && "cursor-zoom-in",
        className,
      )}
      onClick={
        onZoom
          ? (event) => {
              event.stopPropagation();
              onZoom();
            }
          : undefined
      }
      title={onZoom ? "Увеличить постер" : undefined}
      style={{
        background: `linear-gradient(${angle}deg, ${palette.top}, ${palette.bottom})`,
        color: palette.ink,
      }}
      aria-label={`Постер «${movie.title}»`}
      role="img"
    >
      <div
        className="poster-glow"
        style={{
          width: "78%",
          height: "62%",
          left: `${-14 + (hash % 30)}%`,
          top: `${-12 + (hash % 18)}%`,
          background: palette.glow,
          opacity: 0.5,
        }}
      />
      <div
        className="poster-glow"
        style={{
          width: "42%",
          height: "36%",
          right: "-12%",
          bottom: "8%",
          background: palette.glow,
          opacity: 0.32,
        }}
      />
      <div
        className="poster-ring"
        style={{
          width: "72%",
          aspectRatio: "1",
          right: "-34%",
          top: "18%",
          opacity: 0.5,
        }}
      />
      <div
        className="poster-ring"
        style={{
          width: "108%",
          aspectRatio: "1",
          left: "-58%",
          bottom: "-46%",
          opacity: 0.28,
        }}
      />
      <div
        className="absolute bottom-0 left-[16%] top-0 z-[1] w-px bg-white/10"
        aria-hidden
      />
      <div className="poster-grain" />
      <div className="poster-shine" />

      {variant === "xs" ? (
        <span
          className="absolute inset-0 z-[3] flex items-center justify-center font-display text-[15px] font-semibold"
          style={{ textShadow: "0 1px 10px rgba(0,0,0,.4)" }}
        >
          {initial}
        </span>
      ) : (
        <div className="relative z-[3] flex h-full flex-col justify-between p-[9%]">
          <div className="flex items-start justify-between gap-1 text-[6px] font-semibold uppercase leading-none tracking-[0.12em] opacity-70">
            <span className="truncate">{short}</span>
            <span>{movie.year || ""}</span>
          </div>

          <span
            className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 select-none font-display font-bold leading-none opacity-[0.13]"
            style={{ fontSize: variant === "xl" ? 148 : big ? 62 : 40 }}
            aria-hidden
          >
            {initial}
          </span>

          <div>
            <div
              className="mb-[6%] h-px bg-white/40"
              style={{ width: variant === "xl" ? 34 : 18 }}
            />
            <p
              className={cn(
                "poster-title line-clamp-3",
                titleSizes[variant],
              )}
            >
              {movie.title}
            </p>
            {variant === "xl" && (
              <p className="mt-2 text-[7px] font-semibold uppercase tracking-[0.2em] opacity-55">
                {typeLabel(movie.type, customTypes)} · КиноПолка
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
