"use client";

import { Search, UsersRound, X } from "lucide-react";
import { useMemo, useState } from "react";
import { STATUS_LABELS, TYPE_LABELS } from "@/lib/constants";
import type { OverlapGroup } from "@/lib/overlaps";
import type { TypeDef } from "@/lib/types";
import { matchesSmartQuery, plural } from "@/lib/utils";
import { OverlapGroupsList } from "./overlaps-modal";

// Отдельная вкладка «Совпадения». Показывает не только свежие добавления, но и
// всю картинку: у кого из доступных людей есть те же тайтлы и с каким статусом.
export function OverlapsView({
  groups,
  types = [],
}: {
  groups: OverlapGroup[];
  types?: TypeDef[];
}) {
  const [query, setQuery] = useState("");
  const searchQuery = query.trim();
  const people = groups.length;
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);

  // Поиск ищет и по человеку, и по самим тайтлам. Если совпало имя, показываем
  // все его совпадения; иначе оставляем только подходящие строки.
  const filteredGroups = useMemo(() => {
    if (!searchQuery) return groups;
    const result: OverlapGroup[] = [];
    for (const group of groups) {
      const personMatches = matchesSmartQuery(group.user.name, searchQuery);
      const items = personMatches
        ? group.items
        : group.items.filter((item) => {
            const haystack = [
              item.title.title,
              item.theirMovie.title,
              item.theirMovie.originalTitle,
              item.title.year ? String(item.title.year) : "",
              item.title.type ?? "",
              TYPE_LABELS[item.title.type ?? ""] ?? "",
              STATUS_LABELS[item.theirMovie.status],
              item.theirMovie.genres.join(" "),
              item.theirMovie.country,
            ].join(" ");
            return matchesSmartQuery(haystack, searchQuery);
          });
      if (items.length > 0) result.push({ ...group, items });
    }
    return result;
  }, [groups, searchQuery]);

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-accent/20 bg-accent-soft/40 px-4 py-3">
        <p className="flex items-center gap-2 font-display text-[12px] font-medium text-ink">
          <UsersRound className="h-4 w-4 text-accent" />
          {people > 0
            ? `${people} ${plural(people, "человек", "человека", "человек")} с общими тайтлами`
            : "Общих тайтлов пока нет"}
        </p>
        <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
          {people > 0
            ? `Всего ${total} ${plural(total, "совпадение", "совпадения", "совпадений")}. Считаются только листы и списки, к которым у вас есть доступ; статус — тот, что стоит у владельца.`
            : "Как только у вас и у кого-то из доступных людей появится один и тот же тайтл, он появится здесь."}{" "}
          Функцию можно выключить в «Оформлении» → «Совпадения с друзьями».
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Найти по тайтлу, человеку, статусу, жанру или году"
            className="field pl-9 pr-9"
            aria-label="Поиск по совпадениям"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-faint transition hover:text-ink"
              aria-label="Очистить поиск"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {searchQuery && filteredGroups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface-2/40 px-4 py-6 text-center">
            <p className="text-[11px] text-muted">
              По запросу «{searchQuery}» совпадений не нашлось.
            </p>
            <p className="mt-1 text-[10px] text-faint">
              Поиск понимает опечатки и русские/английские буквы — попробуйте
              другое слово.
            </p>
          </div>
        ) : (
          <OverlapGroupsList groups={filteredGroups} types={types} />
        )}
      </div>
    </div>
  );
}
