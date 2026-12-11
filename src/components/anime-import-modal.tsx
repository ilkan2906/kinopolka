"use client";

import { useState } from "react";
import { Download, FileJson, Loader2, Search, Upload, X } from "lucide-react";
import type { MovieDraft } from "@/lib/types";
import { emptyMovieDraft, plural } from "@/lib/utils";
import { pickBestTmdbMatch } from "@/lib/tmdb-match";
import { parseAnimeText, parseAnixartJson, parseProfileId, type AnimeEntry } from "@/lib/anime-import";
import type { TmdbSearchItem } from "@/lib/tmdb";
import { cn } from "@/lib/utils";
import { Badge, Button, Modal } from "./ui";

interface MatchedRow {
  entry: AnimeEntry;
  item: TmdbSearchItem | null;
}

// Импорт аниме: профиль Anixart по номеру, файл или просто вставленный текст.
// Каждая строка ищется в TMDb; ненайденные можно добавить без постера и
// потом обновить кнопкой «Обновить из TMDb».
export function AnimeImportModal({
  open,
  onClose,
  existingTmdbIds,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  existingTmdbIds: number[];
  onImport: (drafts: MovieDraft[], listId: string | null) => number;
}) {
  const [profile, setProfile] = useState("");
  const [text, setText] = useState("");
  const [rows, setRows] = useState<MatchedRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(0);

  const existing = new Set(existingTmdbIds);

  const reset = () => {
    setProfile("");
    setText("");
    setRows(null);
    setBusy(false);
    setError("");
    setDone(0);
  };

  const close = () => {
    reset();
    onClose();
  };

  const match = async (entries: AnimeEntry[]) => {
    if (entries.length === 0) {
      setError("Список пустой — нечего импортировать.");
      return;
    }
    setBusy(true);
    setError("");
    setDone(0);
    const result: MatchedRow[] = [];
    const queue = [...entries];
    const workers = Array.from({ length: 4 }, async () => {
      while (queue.length > 0) {
        const entry = queue.shift();
        if (!entry) return;
        let found: TmdbSearchItem | null = null;
        try {
          const response = await fetch(
            `/api/tmdb?q=${encodeURIComponent(entry.title)}`,
          );
          const data = (await response.json()) as { items?: TmdbSearchItem[] };
          found =
            pickBestTmdbMatch(data.items ?? [], {
              title: entry.title,
              originalTitle: entry.originalTitle,
              year: entry.year,
              kind: "tv",
            }) ?? null;
        } catch {
          found = null;
        }
        result.push({ entry, item: found });
        setDone(result.length);
      }
    });
    await Promise.all(workers);
    // Сохраняем исходный порядок списка.
    const byTitle = new Map(result.map((row) => [row.entry.title, row]));
    setRows(entries.map((entry) => byTitle.get(entry.title) ?? { entry, item: null }));
    setBusy(false);
  };

  const loadProfile = async () => {
    const id = parseProfileId(profile);
    if (!id) {
      setError("Вставьте ссылку на профиль Anixart или его номер.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/anixart?user=${encodeURIComponent(id)}`);
      const data = (await response.json()) as { items?: AnimeEntry[]; error?: string };
      if (!response.ok || !data.items) {
        setError(data.error ?? "Не удалось загрузить список из Anixart.");
        return;
      }
      await match(data.items);
    } catch {
      setError("Не удалось связаться с сервером. Попробуйте файл или текст.");
    } finally {
      setBusy(false);
    }
  };

  const loadText = async () => {
    const source = text.trim();
    if (!source) {
      setError("Вставьте список или выберите файл.");
      return;
    }
    setError("");
    if (source.startsWith("[") || source.startsWith("{")) {
      try {
        await match(parseAnixartJson(JSON.parse(source)));
        return;
      } catch {
        setError("Это не похоже на JSON. Проверьте файл или вставьте список текстом.");
        return;
      }
    }
    await match(parseAnimeText(source));
  };

  const readFile = async (file: File) => {
    const content = await file.text();
    setText(content);
    setError("");
    try {
      if (content.trim().startsWith("[") || content.trim().startsWith("{")) {
        await match(parseAnixartJson(JSON.parse(content)));
      } else {
        await match(parseAnimeText(content));
      }
    } catch {
      setError("Не удалось прочитать файл.");
    }
  };

  const draftOf = (row: MatchedRow): MovieDraft => {
    const base = emptyMovieDraft({
      title: row.item?.title ?? row.entry.title,
      type: "anime",
      status: row.entry.status,
      rating: row.entry.rating,
      year: row.item?.year ?? row.entry.year ?? new Date().getFullYear(),
    });
    if (!row.item) return base;
    return {
      ...base,
      tmdbId: row.item.tmdbId,
      tmdbKind: row.item.kind,
      originalTitle: row.item.originalTitle,
      posterUrl: row.item.posterUrl,
      description: row.item.overview,
      genres: row.item.genres ?? [],
      episodesTotal: row.entry.episodes,
      seasonsTotal: row.item.kind === "tv" ? 1 : null,
    };
  };

  const matched = rows?.filter((row) => row.item).length ?? 0;
  const missing = (rows?.length ?? 0) - matched;
  const toImport = rows?.length ?? 0;

  const runImport = () => {
    if (!rows) return;
    const drafts = rows.map(draftOf);
    const count = onImport(drafts, null);
    reset();
    onClose();
    if (count > 0) {
      // Ничего не показываем: тост выдаёт вызывающая сторона.
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Импорт аниме"
      description="Anixart, файл или список текстом. Каждая строка ищется в TMDb."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Отмена
          </Button>
          <Button
            variant="primary"
            disabled={!rows || rows.length === 0 || busy}
            onClick={runImport}
          >
            <Download className="h-4 w-4" />
            Импортировать {toImport > 0 ? `${toImport} ${plural(toImport, "тайтл", "тайтла", "тайтлов")}` : ""}
          </Button>
        </>
      }
    >
      <div className="space-y-4 px-5 py-4 sm:px-6">
        <div className="rounded-xl border border-line bg-surface-2/50 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            <Search className="h-3.5 w-3.5" />
            Профиль Anixart
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              value={profile}
              onChange={(event) => setProfile(event.target.value)}
              placeholder="Ссылка на профиль или номер из anixart.tv/profile/…"
              className="field min-w-[220px] flex-1 bg-surface text-[12px]"
            />
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void loadProfile()}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              Загрузить
            </Button>
          </div>
          <p className="mt-1.5 text-[9.5px] leading-relaxed text-faint">
            Работает, если профиль открыт и сервис отвечает. Anixart бывает
            заблокирован — тогда используйте файл или текст ниже.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-2/50 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            <FileJson className="h-3.5 w-3.5" />
            Файл или список текстом
          </p>
          <label className="mb-2 block">
            <span className="sr-only">Файл</span>
            <input
              type="file"
              accept=".json,.txt,.csv,application/json,text/plain,text/csv"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void readFile(file);
              }}
              className="block w-full text-[11px] text-muted file:mr-3 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-ink"
            />
          </label>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={5}
            placeholder={"Атака титанов; просмотрено; 9\nКовбой Бибоп — смотрю\nВанпанчмен (2015); в планах"}
            className="field resize-y bg-surface font-mono text-[11px] leading-relaxed"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void loadText()}>
              <Search className="h-3.5 w-3.5" />
              Найти в TMDb
            </Button>
            <span className="text-[9.5px] text-faint">
              Формат строки: «название; статус; оценка». Статусы: смотрю,
              просмотрено, отложено, брошено, в планах.
            </span>
          </div>
        </div>

        {busy && (
          <p className="inline-flex items-center gap-2 text-[11px] text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Ищем в TMDb… {done > 0 ? `найдено строк: ${done}` : ""}
          </p>
        )}

        {error && (
          <div className="rounded-xl border border-negative/30 bg-negative/5 px-3 py-2.5">
            <p className="text-[11px] leading-relaxed text-muted">{error}</p>
          </div>
        )}

        {rows && rows.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="positive">найдено в TMDb: {matched}</Badge>
              {missing > 0 && (
                <Badge tone="neutral">
                  без TMDb: {missing} — добавятся вручную
                </Badge>
              )}
            </div>
            <div className="max-h-[240px] space-y-1 overflow-y-auto pr-1">
              {rows.map((row) => {
                const already = row.item ? existing.has(row.item.tmdbId) : false;
                return (
                  <div
                    key={row.entry.title}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-2 py-1.5",
                      row.item
                        ? "border-line bg-surface"
                        : "border-dashed border-line bg-surface-2/40",
                    )}
                  >
                    {row.item?.posterUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- постер идёт через прокси
                      <img
                        src={row.item.posterUrl}
                        alt=""
                        className="h-12 w-8 shrink-0 rounded object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-8 shrink-0 items-center justify-center rounded bg-surface-3 text-[8px] text-faint">
                        —
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-semibold text-ink">
                        {row.item?.title ?? row.entry.title}
                      </p>
                      <p className="truncate text-[9.5px] text-faint">
                        {row.entry.title}
                        {row.item?.year ? ` · ${row.item.year}` : ""}
                        {row.entry.rating ? ` · оценка ${row.entry.rating}` : ""}
                        {already ? " · уже есть" : ""}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[9px] text-muted">
                      {row.entry.status === "watched"
                        ? "просмотрено"
                        : row.entry.status === "watching"
                          ? "смотрю"
                          : row.entry.status === "postponed"
                            ? "отложено"
                            : row.entry.status === "dropped"
                              ? "брошено"
                              : "в планах"}
                    </span>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setRows(null)}
              className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-faint transition hover:text-negative"
            >
              <X className="h-3 w-3" />
              Очистить список
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
