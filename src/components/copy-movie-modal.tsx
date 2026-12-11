"use client";

import { useState } from "react";
import { Copy, Layers3, Loader2 } from "lucide-react";
import type { Movie, TypeDef } from "@/lib/types";
import { plural, typeLabel } from "@/lib/utils";
import { Button, Modal } from "./ui";

export function CopyMovieModal({
  open,
  onClose,
  movie,
  types = [],
  collectionParts,
  onCopy,
}: {
  open: boolean;
  onClose: () => void;
  movie: Movie;
  types?: TypeDef[];
  collectionParts: Movie[];
  onCopy: (options: {
    includeCollection: boolean;
    collectionName: string;
  }) => Promise<number>;
}) {
  const hasCollection = Boolean(movie.collection.trim()) && collectionParts.length > 1;
  const [includeCollection, setIncludeCollection] = useState(hasCollection);
  const [collectionName, setCollectionName] = useState(movie.collection.trim());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const name = collectionName.trim();
    if (includeCollection && !name) {
      setError("Введите название коллекции.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const added = await onCopy({
        includeCollection,
        collectionName: name,
      });
      if (added === 0) {
        setError("Эти тайтлы уже есть в вашем листе.");
        return;
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={
        <span className="flex items-center gap-2">
          <Copy className="h-4 w-4 text-accent" />
          Добавить себе
        </span>
      }
      description="Копия появится в вашем листе. Статус, оценка, комментарий и прогресс не переносятся — их вы поставите сами."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Отмена
          </Button>
          <Button
            variant="primary"
            onClick={() => void submit()}
            disabled={busy}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            Добавить на полку
          </Button>
        </>
      }
    >
      <div className="space-y-3 px-5 py-4">
        <div className="rounded-lg border border-line bg-surface-2/50 px-2.5 py-2">
          <p className="text-[11.5px] font-semibold text-ink">{movie.title}</p>
          <p className="mt-0.5 text-[9.5px] text-faint">
            {movie.year || "—"} · {typeLabel(movie.type, types)}
          </p>
        </div>

        {hasCollection && (
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line bg-surface px-2.5 py-2">
            <input
              type="checkbox"
              checked={includeCollection}
              onChange={(event) => setIncludeCollection(event.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
            />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
                <Layers3 className="h-3 w-3 text-accent" />
                Вся коллекция «{movie.collection.trim()}»
              </span>
              <span className="mt-0.5 block text-[9.5px] leading-relaxed text-faint">
                {collectionParts.length}{" "}
                {plural(collectionParts.length, "часть", "части", "частей")}.
                Уже добавленные части не будут дублироваться.
              </span>
            </span>
          </label>
        )}

        {(includeCollection || movie.collection.trim()) && (
          <label className="block">
            <span className="label">
              {includeCollection ? "Название коллекции" : "Коллекция"}
            </span>
            <input
              value={collectionName}
              onChange={(event) => setCollectionName(event.target.value)}
              maxLength={80}
              placeholder="Можно изменить название"
              className="field"
            />
            <span className="mt-1 block text-[9px] leading-relaxed text-faint">
              Название можно поменять как угодно — оно будет только у вас.
            </span>
          </label>
        )}

        {error && (
          <p className="rounded-lg border border-negative/25 bg-negative/10 px-2.5 py-2 text-[10.5px] leading-relaxed text-negative">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
