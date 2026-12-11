"use client";

import { ArrowRight, History, Undo2 } from "lucide-react";
import { FIELD_LABELS, USERS } from "@/lib/constants";
import type { HistoryEntry } from "@/lib/types";
import { cn, formatHistoryValue, relativeTime } from "@/lib/utils";
import { Avatar } from "./ui";

export function HistoryPanel({
  entries,
  emptyText = "Изменений пока нет — это первое значение.",
  onRevert,
  showField = false,
  limit = 30,
  className,
}: {
  entries: HistoryEntry[];
  emptyText?: string;
  onRevert?: (entryId: string) => void;
  showField?: boolean;
  limit?: number;
  className?: string;
}) {
  const sorted = [...entries]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);

  if (sorted.length === 0) {
    return (
      <div className={cn("px-1 py-6 text-center", className)}>
        <History className="mx-auto mb-2 h-4 w-4 text-faint" />
        <p className="text-[11.5px] leading-relaxed text-faint">{emptyText}</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      {sorted.map((entry) => {
        const user = USERS.find((item) => item.id === entry.userId) ?? USERS[0];
        const isCreated = entry.field === "created";
        const canRevert =
          Boolean(onRevert) &&
          !isCreated &&
          entry.oldValue !== null &&
          entry.oldValue !== undefined;

        return (
          <div key={entry.id} className="flex gap-2.5">
            <Avatar user={user} size={24} className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[12px] font-semibold text-ink">
                  {user.name}
                </span>
                <span
                  className="shrink-0 text-[10px] text-faint"
                  title={new Date(entry.at).toLocaleString("ru-RU")}
                >
                  {relativeTime(entry.at)}
                </span>
              </div>

              {isCreated ? (
                <p className="mt-0.5 text-[11.5px] leading-snug text-muted">
                  добавил(а) тайтл в таблицу
                </p>
              ) : (
                <>
                  {showField && (
                    <p className="mt-0.5 text-[10.5px] font-medium text-faint">
                      {FIELD_LABELS[entry.field] ?? entry.field}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] leading-snug">
                    <span className="max-w-full truncate rounded bg-surface-3 px-1.5 py-0.5 text-muted">
                      {formatHistoryValue(entry.field, entry.oldValue)}
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-faint" />
                    <span className="max-w-full truncate rounded bg-accent-soft px-1.5 py-0.5 font-medium text-accent">
                      {formatHistoryValue(entry.field, entry.newValue)}
                    </span>
                  </div>
                  {canRevert && (
                    <button
                      type="button"
                      onClick={() => onRevert?.(entry.id)}
                      className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-semibold text-accent transition hover:underline"
                    >
                      <Undo2 className="h-3 w-3" />
                      Вернуть это значение
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
