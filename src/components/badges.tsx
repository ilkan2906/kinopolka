"use client";

import {
  Ban,
  Bookmark,
  CalendarClock,
  Clapperboard,
  Clock3,
  Eye,
  Film,
  Ghost,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Tv,
} from "lucide-react";
import { STATUS_LABELS } from "@/lib/constants";
import type { MediaType, TypeDef, WatchStatus } from "@/lib/types";
import { cn, typeLabel } from "@/lib/utils";

const statusStyles: Record<
  WatchStatus,
  { icon: typeof Eye; className: string }
> = {
  watched: {
    icon: Eye,
    className: "bg-positive/10 text-positive border-positive/20",
  },
  watched_continue: {
    icon: CalendarClock,
    className: "bg-[#8fd694]/10 text-[#8fd694] border-[#8fd694]/25",
  },
  rewatch: {
    icon: RotateCcw,
    className: "bg-[#5fd1c5]/10 text-[#5fd1c5] border-[#5fd1c5]/25",
  },
  watching: {
    icon: Play,
    className: "bg-accent-soft text-accent border-accent/25",
  },
  want: {
    icon: Bookmark,
    className: "bg-[#6ea8fe]/10 text-[#6ea8fe] border-[#6ea8fe]/20",
  },
  postponed: {
    icon: Clock3,
    className: "bg-[#9b8cff]/10 text-[#9b8cff] border-[#9b8cff]/20",
  },
  dropped: {
    icon: Ban,
    className: "bg-negative/10 text-negative border-negative/20",
  },
};

export function StatusPill({
  status,
  label,
  color,
  size = "md",
  className,
}: {
  status: WatchStatus;
  // Подпись и цвет берутся из набора владельца листа: у каждого человека
  // свои названия статусов, но id остаются стабильными.
  label?: string;
  color?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const spec = statusStyles[status] ?? {
    icon: Sparkles,
    className: "bg-surface-2 text-ink border-line",
  };
  const Icon = spec.icon;
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border font-semibold",
        size === "sm"
          ? "px-2 py-0.5 text-[10px] leading-4"
          : "px-2.5 py-1 text-[11px] leading-4",
        spec.className,
        className,
      )}
      style={
        color
          ? {
              color,
              borderColor: `${color}55`,
              background: `${color}1a`,
            }
          : undefined
      }
    >
      <Icon className={size === "sm" ? "h-2.5 w-2.5" : "h-3 w-3"} />
      <span className="truncate">
        {label ?? STATUS_LABELS[status] ?? status}
      </span>
    </span>
  );
}

export const TYPE_ICONS: Record<MediaType, typeof Film> = {
  movie: Film,
  series: Tv,
  cartoon: Clapperboard,
  animatedSeries: Tv,
  anime: Sparkles,
  dorama: Tv,
  other: Film,
};

export function TypeChip({
  type,
  customTypes = [],
  className,
  withIcon = true,
}: {
  type: MediaType;
  customTypes?: TypeDef[];
  className?: string;
  withIcon?: boolean;
}) {
  const Icon = TYPE_ICONS[type] ?? Film;
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 text-[11.5px] font-medium text-muted",
        className,
      )}
    >
      {withIcon && <Icon className="h-3.5 w-3.5 shrink-0 text-faint" />}
      <span className="truncate">{typeLabel(type, customTypes)}</span>
    </span>
  );
}

export function RatingValue({
  value,
  className,
  emptyLabel = "—",
}: {
  value: number | null;
  className?: string;
  emptyLabel?: string;
}) {
  if (value === null) {
    return (
      <span className={cn("text-[12px] text-faint", className)}>
        {emptyLabel}
      </span>
    );
  }
  const color =
    value >= 9
      ? "text-accent"
      : value >= 7
        ? "text-positive"
        : value >= 5
          ? "text-ink"
          : "text-negative";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[13px] font-bold tabular-nums",
        color,
        className,
      )}
    >
      <Star className="h-3 w-3 fill-current" />
      {value}
    </span>
  );
}

export function TypeIcon({
  type,
  className,
}: {
  type: MediaType;
  className?: string;
}) {
  const Icon = TYPE_ICONS[type] ?? Film;
  return <Icon className={className} />;
}

export function GhostIcon({ className }: { className?: string }) {
  return <Ghost className={className} />;
}
