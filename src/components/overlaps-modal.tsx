"use client";

import { Sparkles, UsersRound } from "lucide-react";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import type { OverlapGroup } from "@/lib/overlaps";
import type { TypeDef } from "@/lib/types";
import { plural, typeLabel } from "@/lib/utils";
import { Avatar, Button, Modal } from "./ui";

// Содержимое совпадений вынесено отдельно: одинаковый список показывается и в
// окне после добавления тайтла, и на отдельной вкладке «Совпадения».
export function OverlapGroupsList({
  groups,
  types = [],
  focus = false,
}: {
  groups: OverlapGroup[];
  types?: TypeDef[];
  focus?: boolean;
}) {
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);

  if (total === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line bg-surface-2/40 px-4 py-8 text-center text-[11.5px] leading-relaxed text-faint">
        {focus
          ? "Ни у кого из доступных вам людей этого тайтла пока нет."
          : "Совпадений пока нет: ни у кого из доступных вам людей нет таких же тайтлов."}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-[10.5px] text-muted">
        {groups.length}{" "}
        {plural(groups.length, "человек", "человека", "человек")} · {total}{" "}
        {plural(total, "совпадение", "совпадения", "совпадений")}
      </p>
      {groups.map((group) => (
        <div
          key={group.user.id}
          className="overflow-hidden rounded-xl border border-line bg-surface-2/40"
        >
          <div className="flex items-center gap-2 border-b border-line/70 px-3 py-2">
            <Avatar user={group.user} size={26} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-semibold text-ink">
                {group.user.name}
              </p>
              <p className="text-[9.5px] text-faint">
                {group.items.length}{" "}
                {plural(
                  group.items.length,
                  "совпадение",
                  "совпадения",
                  "совпадений",
                )}
              </p>
            </div>
          </div>
          <div className="divide-y divide-line/60">
            {group.items.map((item) => (
              <div
                key={`${group.user.id}:${item.theirMovie.id}:${item.title.title}:${item.title.year}`}
                className="flex items-start gap-2 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11.5px] font-medium text-ink">
                    {item.title.title}
                  </p>
                  <p className="mt-0.5 text-[9.5px] text-faint">
                    {[
                      item.title.year || null,
                      typeLabel(item.title.type ?? "", types),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    {item.theirMovie.title !== item.title.title
                      ? ` · у него: ${item.theirMovie.title}`
                      : ""}
                  </p>
                </div>
                <span
                  className="shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold"
                  style={{
                    color: STATUS_COLORS[item.theirMovie.status],
                    borderColor: `${STATUS_COLORS[item.theirMovie.status]}55`,
                    background: `${STATUS_COLORS[item.theirMovie.status]}14`,
                  }}
                >
                  {STATUS_LABELS[item.theirMovie.status]}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function OverlapsModal({
  open,
  onClose,
  groups,
  types = [],
  focus = false,
}: {
  open: boolean;
  onClose: () => void;
  groups: OverlapGroup[];
  types?: TypeDef[];
  // true — окно открылось сразу после добавления тайтла: заголовок и подпись
  // говорят не про всю полку, а про только что добавленное.
  focus?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={
        <span className="flex items-center gap-2">
          {focus ? (
            <Sparkles className="h-4 w-4 text-accent" />
          ) : (
            <UsersRound className="h-4 w-4 text-accent" />
          )}
          {focus ? "У других уже есть этот тайтл" : "Совпадения с друзьями"}
        </span>
      }
      description={
        focus
          ? "Показываем только те листы, к которым у вас есть доступ. Статус — тот, который стоит у владельца листа."
          : "Тайтлы, которые есть и у вас, и в доступных вам чужих листах. Статус показывает, на какой стадии у другого человека."
      }
      footer={
        <Button variant="primary" size="sm" onClick={onClose}>
          Понятно
        </Button>
      }
    >
      <div className="space-y-3 px-5 py-4">
        <OverlapGroupsList groups={groups} types={types} focus={focus} />
      </div>
    </Modal>
  );
}
