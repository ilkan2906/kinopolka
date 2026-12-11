import type { CastMember, SeasonInfo } from "./types";

export interface TmdbSearchItem {
  key: string;
  tmdbId: number;
  kind: "movie" | "tv";
  title: string;
  originalTitle: string;
  year: number;
  type: string;
  genres: string[];
  country?: string;
  posterUrl: string;
  overview: string;
  // Заполняются при подборе по фильтрам: в поиске TMDb их нет.
  rating?: number | null;
  votes?: number;
}

export interface TmdbDetails extends TmdbSearchItem {
  country: string;
  durationMin: number | null;
  seasonsTotal: number | null;
  episodesTotal: number | null;
  episodeDurationMin: number | null;
  directors: string[];
  actors: string[];
  // Актёры с ролями и фотографиями. Для аниме и мультфильмов это актёры
  // озвучки — TMDb не разделяет их на отдельный список.
  cast: CastMember[];
  ageRating: string;
  // Точная таблица сезонов из TMDb: номер сезона и число серий.
  seasonEpisodes: SeasonInfo[];
  // Официальная коллекция (для фильмов) — чтобы подтягивать новые части.
  collectionId: number | null;
  collectionName: string;
  // Ключ трейлера YouTube. Храним только ключ, а не всю ссылку.
  trailerKey: string | null;
  companies: { id: number; name: string }[];
}

export interface TmdbCollectionPart {
  tmdbId: number;
  title: string;
  originalTitle: string;
  year: number;
  posterUrl: string;
  overview: string;
}

export interface TmdbCollection {
  id: number;
  name: string;
  overview: string;
  posterUrl: string;
  parts: TmdbCollectionPart[];
}

export interface TmdbCollectionHit {
  id: number;
  name: string;
  overview: string;
  posterUrl: string;
}

// Поиск студии/компании или человека — чтобы добавить сразу всё, что
// относится к выбранному критерию.
export interface TmdbCompanyHit {
  id: number;
  name: string;
  logoUrl: string;
  country: string;
}

export interface TmdbPersonHit {
  id: number;
  name: string;
  profileUrl: string;
  knownFor: string;
}

// Короткая карточка тайтла для подборки по студии/режиссёру.
export interface TmdbShelfItem {
  tmdbId: number;
  kind: "movie" | "tv";
  title: string;
  originalTitle: string;
  year: number;
  posterUrl: string;
  overview: string;
}

export function tmdbTypeLabel(kind: "movie" | "tv") {
  return kind === "tv" ? "Сериал" : "Фильм";
}
