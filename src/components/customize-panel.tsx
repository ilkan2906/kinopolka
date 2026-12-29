"use client";

import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CloudOff,
  Copy,
  Clapperboard,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  KeyRound,
  QrCode,
  Loader2,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Rows3,
  Rows4,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { ACCENTS, STATUS_OPTIONS } from "@/lib/constants";
import type {
  ColumnSettings,
  Density,
  PosterSize,
  Settings,
  StatusDef,
  TableColumnKey,
} from "@/lib/types";
import type { DbUsage } from "@/lib/store-types";
import { STATUS_COLOR_CHOICES, optionsFromDefs } from "@/lib/statuses";
import { cn, normalizeColumnOrder } from "@/lib/utils";
import { Button, Drawer, ProgressBar, Switch } from "./ui";

const accentPreview: Record<string, string> = {
  gold: "#e8b45a",
  rose: "#e36d7a",
  violet: "#9b8cff",
  teal: "#5fd1c5",
  blue: "#6ea8fe",
};

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 МБ";
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  if (mb < 1024) {
    return `${mb.toLocaleString("ru-RU", { maximumFractionDigits: 1 })} МБ`;
  }
  return `${(mb / 1024).toLocaleString("ru-RU", {
    maximumFractionDigits: 2,
  })} ГБ`;
}

const columnLabels: {
  key: Exclude<keyof ColumnSettings, "type">;
  label: string;
  description: string;
}[] = [  {
    key: "genres",
    label: "Жанры",
    description: "До двух жанров в строке",
  },
  {
    key: "credits",
    label: "Режиссёры и актёры",
    description: "Создатели и возрастной рейтинг (на широких экранах)",
  },
  {
    key: "rating",
    label: "Оценка",
    description: "Быстрая оценка от 1 до 10",
  },
  {
    key: "dates",
    label: "Даты просмотра",
    description: "Когда начали и закончили",
  },
  {
    key: "comment",
    label: "Комментарий",
    description: "Короткие впечатления в строке",
  },
  {
    key: "episodes",
    label: "Серии и время",
    description: "Сезоны, серии, прогресс и хронометраж",
  },
  {
    key: "year",
    label: "Год",
    description: "Год выхода тайтла",
  },
  {
    key: "updated",
    label: "Кто обновил",
    description: "Автор последней правки и время (на широких экранах)",
  },
  {
    key: "actions",
    label: "Меню действий",
    description: "Кнопки «Открыть», «Изменить», «Удалить» в конце строки",
  },
];

// Подписи для всех столбцов — включая те, что показываются всегда. Нужны для
// блока «Порядок столбцов», где человек меняет их местами стрелками.
const ORDER_LABELS: Record<TableColumnKey, string> = {
  index: "№",
  title: "Тайтл",
  type: "Тип",
  status: "Статус",
  genres: "Жанры",
  credits: "Режиссёры / актёры",
  episodes: "Серии / время",
  year: "Год",
  rating: "Оценка",
  dates: "Даты",
  comment: "Комментарий",
  updated: "Обновлено",
  actions: "Действия",
};

export function CustomizePanel({
  open,
  onClose,
  settings,
  onUpdate,
  onToggleColumn,
  onMoveColumn,
  onResetColumnOrder,
  onResetSettings,
  onExport,
  onExportCsv,
  onImport,
  onOpenExcel,
  onOpenAnimeImport,
  onShowLoginCode,
  onRequestResetDemo,
  onResetColumnWidths,
  dbUsage,
  dbUsageBusy,
  onRefreshDbUsage,
  loginCode,
  loginCodeBusy,
  onRegenerateLoginCode,
  mode = "demo",
  statuses = [],
  canManageStatuses = true,
  onAddStatus,
  onUpdateStatus,
  onDeleteStatus,
  onMoveStatus,
}: {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  onUpdate: (patch: Partial<Settings>) => void;
  onToggleColumn: (key: keyof ColumnSettings) => void;
  onMoveColumn?: (key: TableColumnKey, direction: "up" | "down") => void;
  onResetColumnOrder?: () => void;
  onResetSettings: () => void;
  onExport: () => void;
  onExportCsv: () => void;
  onImport: (file: File) => void;
  onOpenExcel: () => void;
  onOpenAnimeImport: () => void;
  /** Открыть окно с QR-кодом для входа. */
  onShowLoginCode?: () => void;
  onRequestResetDemo: () => void;
  onResetColumnWidths?: () => void;
  dbUsage?: DbUsage | null;
  dbUsageBusy?: boolean;
  onRefreshDbUsage?: () => void;
  loginCode?: string | null;
  loginCodeBusy?: boolean;
  onRegenerateLoginCode?: () => void;
  mode?: "demo" | "cloud";
  statuses?: StatusDef[];
  canManageStatuses?: boolean;
  onAddStatus?: (label: string, color: string) => void;
  onUpdateStatus?: (id: string, patch: { label?: string; color?: string }) => void;
  onDeleteStatus?: (id: string) => void;
  onMoveStatus?: (id: string, direction: "up" | "down") => void;
}) {
  const cloud = mode === "cloud";
  const fileRef = useRef<HTMLInputElement>(null);
  const [newStatusLabel, setNewStatusLabel] = useState("");
  const [newStatusColor, setNewStatusColor] = useState(
    STATUS_COLOR_CHOICES[0],
  );
  const statusOptions =
    statuses.length > 0 ? optionsFromDefs(statuses) : STATUS_OPTIONS;
  const columnsCount = columnLabels.filter(
    (column) => settings.columns[column.key],
  ).length;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Оформление и данные"
      subtitle="Всё сохраняется автоматически в этом браузере"
      width="max-w-[430px]"
    >
      <div className="space-y-6 px-5 py-4">
        <section>
          <div className="mb-2 flex items-center gap-2">
            <Palette className="h-3.5 w-3.5 text-accent" />
            <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              Тема
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: "dark", label: "Тёмная", icon: Moon },
                { value: "light", label: "Светлая", icon: Sun },
              ] as const
            ).map((theme) => {
              const Icon = theme.icon;
              const active = settings.theme === theme.value;
              return (
                <button
                  key={theme.value}
                  type="button"
                  onClick={() => onUpdate({ theme: theme.value })}
                  className={cn(
                    "relative overflow-hidden rounded-xl border p-2 text-left transition",
                    active
                      ? "border-accent/60 bg-accent-soft/40"
                      : "border-line bg-surface-2 hover:border-line-strong",
                  )}
                >
                  <div
                    className={cn(
                      "relative h-14 overflow-hidden rounded-lg border",
                      theme.value === "dark"
                        ? "border-white/10 bg-[#101217]"
                        : "border-black/10 bg-[#fbf9f4]",
                    )}
                  >
                    <div
                      className={cn(
                        "absolute inset-x-2 top-2 h-1.5 rounded-full",
                        theme.value === "dark"
                          ? "bg-white/15"
                          : "bg-black/10",
                      )}
                    />
                    <div
                      className={cn(
                        "absolute left-2 top-5 h-6 w-8 rounded",
                        theme.value === "dark"
                          ? "bg-white/10"
                          : "bg-black/[0.06]",
                      )}
                    />
                    <div
                      className={cn(
                        "absolute bottom-2 left-2 right-2 h-1.5 rounded-full",
                        theme.value === "dark"
                          ? "bg-white/10"
                          : "bg-black/[0.06]",
                      )}
                    />
                    <div className="absolute right-2 top-5 h-6 w-4 rounded bg-accent/80" />
                  </div>
                  <div className="mt-2 flex items-center justify-between px-0.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
                      <Icon className="h-3 w-3 text-muted" />
                      {theme.label}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-accent" />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Акцент
          </h3>
          <div className="flex flex-wrap gap-2">
            {ACCENTS.map((accent) => {
              const active = settings.accent === accent.value;
              return (
                <button
                  key={accent.value}
                  type="button"
                  onClick={() => onUpdate({ accent: accent.value })}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[10.5px] font-medium transition",
                    active
                      ? "border-accent/50 bg-accent-soft text-ink"
                      : "border-line bg-surface-2 text-muted hover:border-line-strong",
                  )}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-black/10"
                    style={{ background: accentPreview[accent.value] }}
                  />
                  {accent.label}
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Плотность
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: "cozy", label: "Уютно", icon: Rows3 },
                { value: "compact", label: "Компактно", icon: Rows4 },
              ] as const
            ).map((density) => {
              const Icon = density.icon;
              const active = settings.density === density.value;
              return (
                <button
                  key={density.value}
                  type="button"
                  onClick={() =>
                    onUpdate({ density: density.value as Density })
                  }
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium transition",
                    active
                      ? "border-accent/50 bg-accent-soft text-ink"
                      : "border-line bg-surface-2 text-muted hover:border-line-strong",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {density.label}
                  {active && (
                    <Check className="ml-auto h-3.5 w-3.5 text-accent" />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Статус нового тайтла
          </h3>
          <label className="block">
            <span className="label">Статус по умолчанию</span>
            <select
              value={settings.defaultStatus}
              onChange={(event) =>
                onUpdate({
                  defaultStatus: event.target.value as Settings["defaultStatus"],
                })
              }
              className="field"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
              {!statusOptions.some(
                (option) => option.value === settings.defaultStatus,
              ) && (
                <option value={settings.defaultStatus}>
                  {settings.defaultStatus}
                </option>
              )}
            </select>
          </label>
          <div className="mt-2 rounded-xl border border-line bg-surface-2/50 px-3">
            <Switch
              checked={settings.useLastStatus}
              onChange={() =>
                onUpdate({ useLastStatus: !settings.useLastStatus })
              }
              label="Брать статус последнего тайтла"
              description="Например, вы отметили «Короля Льва» просмотренным — у «Короля Льва 2» статус тоже будет «Просмотрено». Если выключено, ставится статус по умолчанию."
            />
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Свои статусы
          </h3>
          <p className="mb-2 text-[9.5px] leading-relaxed text-faint">
            Названия и цвета видны только в вашем листе. У каждого участника
            свой набор: чужие статусы не редактируются.
          </p>
          <div className="space-y-1.5">
            {statuses.map((status, index) => (
              <div
                key={status.id}
                className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/60 px-2 py-1.5"
              >
                <input
                  type="color"
                  value={status.color}
                  disabled={!canManageStatuses || !onUpdateStatus}
                  onChange={(event) =>
                    onUpdateStatus?.(status.id, { color: event.target.value })
                  }
                  title="Цвет статуса"
                  aria-label={`Цвет статуса «${status.label}»`}
                  className="h-6 w-6 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0"
                />
                <input
                  defaultValue={status.label}
                  disabled={!canManageStatuses || !onUpdateStatus}
                  onBlur={(event) => {
                    const value = event.target.value.trim();
                    if (value && value !== status.label) {
                      onUpdateStatus?.(status.id, { label: value });
                    } else if (!value) {
                      event.target.value = status.label;
                    }
                  }}
                  maxLength={40}
                  className="field h-7 min-w-0 flex-1 py-1 text-[11px]"
                />
                <button
                  type="button"
                  title="Выше"
                  disabled={index === 0 || !canManageStatuses || !onMoveStatus}
                  onClick={() => onMoveStatus?.(status.id, "up")}
                  className="rounded p-1 text-faint transition hover:bg-surface-3 hover:text-ink disabled:pointer-events-none disabled:opacity-30"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Ниже"
                  disabled={
                    index === statuses.length - 1 ||
                    !canManageStatuses ||
                    !onMoveStatus
                  }
                  onClick={() => onMoveStatus?.(status.id, "down")}
                  className="rounded p-1 text-faint transition hover:bg-surface-3 hover:text-ink disabled:pointer-events-none disabled:opacity-30"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title={
                    statuses.length <= 1
                      ? "Последний статус удалить нельзя"
                      : "Удалить статус"
                  }
                  disabled={
                    statuses.length <= 1 ||
                    !canManageStatuses ||
                    !onDeleteStatus
                  }
                  onClick={() => onDeleteStatus?.(status.id)}
                  className="rounded p-1 text-faint transition hover:bg-negative/10 hover:text-negative disabled:pointer-events-none disabled:opacity-30"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          {canManageStatuses && onAddStatus && (
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="color"
                value={newStatusColor}
                onChange={(event) => setNewStatusColor(event.target.value)}
                title="Цвет нового статуса"
                aria-label="Цвет нового статуса"
                className="h-8 w-8 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0"
              />
              <input
                value={newStatusLabel}
                onChange={(event) => setNewStatusLabel(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && newStatusLabel.trim()) {
                    onAddStatus(newStatusLabel.trim(), newStatusColor);
                    setNewStatusLabel("");
                  }
                }}
                placeholder="Новый статус"
                maxLength={40}
                className="field h-8 flex-1 py-1 text-[11px]"
              />
              <Button
                size="sm"
                variant="secondary"
                className="h-8"
                disabled={!newStatusLabel.trim()}
                onClick={() => {
                  onAddStatus(newStatusLabel.trim(), newStatusColor);
                  setNewStatusLabel("");
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Добавить
              </Button>
            </div>
          )}
          {canManageStatuses && (
            <div className="mt-2 flex flex-wrap gap-1">
              {STATUS_COLOR_CHOICES.map((color) => (
                <button
                  key={color}
                  type="button"
                  title={color}
                  aria-label={`Цвет ${color}`}
                  onClick={() => setNewStatusColor(color)}
                  className={cn(
                    "h-5 w-5 rounded-full border-2 transition",
                    newStatusColor === color
                      ? "border-ink"
                      : "border-transparent hover:border-line-strong",
                  )}
                  style={{ background: color }}
                />
              ))}
            </div>
          )}
        </section>

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Изображения
          </h3>
          <div className="rounded-xl border border-line bg-surface-2/50 px-3">
            <Switch
              checked={settings.showPosters}
              onChange={() => onUpdate({ showPosters: !settings.showPosters })}
              label="Показывать постеры"
              description="Если сайт тормозит или экономите трафик — выключите. Вместо обложек останутся лёгкие цветные заглушки."
            />
          </div>
          <p className="mt-1.5 text-[9px] leading-relaxed text-faint">
            Постеры загружаются с сервера небольшими порциями и только когда
            попадают в экран. Отключение помогает на слабом интернете и старых
            телефонах.
          </p>
        </section>

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Размер постера
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "sm", label: "S" },
                { value: "md", label: "M" },
                { value: "lg", label: "L" },
              ] as const
            ).map((size) => {
              const active = settings.poster === size.value;
              return (
                <button
                  key={size.value}
                  type="button"
                  onClick={() =>
                    onUpdate({ poster: size.value as PosterSize })
                  }
                  className={cn(
                    "flex h-9 items-center justify-center rounded-lg border text-[11px] font-bold transition",
                    active
                      ? "border-accent/50 bg-accent-soft text-accent"
                      : "border-line bg-surface-2 text-muted hover:border-line-strong",
                  )}
                >
                  {size.label}
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              Колонки
            </h3>
            <span className="text-[9.5px] text-faint">
              {columnsCount} из {columnLabels.length}
            </span>
          </div>
          <div className="divide-y divide-line">
            {columnLabels.map((column) => (
              <Switch
                key={column.key}
                checked={settings.columns[column.key]}
                onChange={() => onToggleColumn(column.key)}
                label={column.label}
                description={column.description}
              />
            ))}
            <p className="pt-2 text-[9px] leading-relaxed text-faint">
              Название, тип и статус показываются всегда — это основа строки,
              без них таблица теряет смысл. Остальные колонки скрываются по
              желанию, настройка хранится в этом браузере.
            </p>
            <div className="flex items-center justify-between gap-2 pt-2">
              <span className="text-[9px] leading-relaxed text-faint">
                Ширину столбцов можно менять мышью прямо в таблице — как в
                Excel.
              </span>
              {onResetColumnWidths && (
                <button
                  type="button"
                  onClick={onResetColumnWidths}
                  className="shrink-0 text-[9.5px] font-semibold text-accent hover:underline"
                >
                  Сбросить ширины
                </button>
              )}
            </div>
          </div>
        </section>

        <section>
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              Порядок столбцов
            </h3>
            {onResetColumnOrder && (
              <button
                type="button"
                onClick={onResetColumnOrder}
                className="shrink-0 text-[9.5px] font-semibold text-accent hover:underline"
              >
                Сбросить
              </button>
            )}
          </div>
          <p className="mb-1.5 text-[9px] leading-relaxed text-faint">
            Меняйте столбцы местами стрелками — таблица перестроится сразу.
            Скрытые галочками столбцы не показываются, но порядок сохраняется.
          </p>
          <div className="divide-y divide-line rounded-xl border border-line bg-surface-2/40 px-2">
            {normalizeColumnOrder(settings.columnOrder).map((key, index, all) => (
              <div
                key={key}
                className="flex items-center justify-between gap-2 py-1.5"
              >
                <span className="truncate text-[11px] font-medium text-ink">
                  {ORDER_LABELS[key]}
                </span>
                {onMoveColumn && (
                  <span className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      title="Влево"
                      aria-label={`Сдвинуть «${ORDER_LABELS[key]}» влево`}
                      disabled={index === 0}
                      onClick={() => onMoveColumn(key, "up")}
                      className="rounded-md border border-line bg-surface p-1 text-faint transition hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3 -rotate-90" />
                    </button>
                    <button
                      type="button"
                      title="Вправо"
                      aria-label={`Сдвинуть «${ORDER_LABELS[key]}» вправо`}
                      disabled={index === all.length - 1}
                      onClick={() => onMoveColumn(key, "down")}
                      className="rounded-md border border-line bg-surface p-1 text-faint transition hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3 -rotate-90" />
                    </button>
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Совпадения с друзьями
          </h3>
          <div className="rounded-xl border border-line bg-surface-2/50 px-3">
            <Switch
              checked={settings.showOverlaps}
              onChange={() => onUpdate({ showOverlaps: !settings.showOverlaps })}
              label="Показывать совпадения"
              description="Кнопка «Совпадения» в шапке и подсказка после добавления: у кого из доступных людей уже есть этот тайтл и с каким статусом."
            />
          </div>
        </section>

        {cloud && (
          <section>
            <div className="mb-2 flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5 text-accent" />
              <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                Код входа
              </h3>
            </div>
            <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-3">
              <p className="text-[10px] leading-relaxed text-muted">
                По этому коду вы входите без логина и пароля. Он виден только
                вам. Если код потерялся — на экране входа нажмите «Восстановить
                по почте».
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-accent/30 bg-accent-soft/50 px-3 py-1.5 font-mono text-[15px] font-semibold tracking-[0.16em] text-ink">
                  {loginCode ?? "— — — —"}
                </span>
                {loginCode && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!loginCode) return;
                      void navigator.clipboard?.writeText(loginCode);
                    }}
                    title="Скопировать код"
                    aria-label="Скопировать код"
                    className="rounded-md border border-line bg-surface p-1.5 text-faint transition hover:text-accent"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                )}
                {onRegenerateLoginCode && (
                  <button
                    type="button"
                    disabled={loginCodeBusy}
                    onClick={onRegenerateLoginCode}
                    className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1.5 text-[10px] font-semibold text-muted transition hover:text-accent disabled:opacity-50"
                  >
                    <RefreshCw
                      className={
                        loginCodeBusy ? "h-3 w-3 animate-spin" : "h-3 w-3"
                      }
                    />
                    Новый код
                  </button>
                )}
                {loginCode && onShowLoginCode && (
                  <button
                    type="button"
                    onClick={onShowLoginCode}
                    className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1.5 text-[10px] font-semibold text-muted transition hover:border-accent/40 hover:text-ink"
                    title="Показать QR-код для входа с телефона"
                  >
                    <QrCode className="h-3 w-3 text-accent" />
                    QR-код
                  </button>
                )}
              </div>
              <p className="mt-2 text-[9px] leading-relaxed text-faint">
                Старый код после создания нового перестаёт работать.
              </p>
            </div>
            <p className="mt-1.5 text-[9px] leading-relaxed text-faint">
              «QR-код» открывает окно с картинкой: наведите камеру телефона —
              сайт войдёт сам.
            </p>
          </section>
        )}

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Данные
          </h3>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onExport}
              className="menu-item border border-line bg-surface-2/50 px-3 py-2.5"
            >
              <Download className="h-3.5 w-3.5 text-accent" />
              <span className="flex-1">
                <span className="block text-[11.5px] font-semibold">
                  Экспорт в JSON
                </span>
                <span className="block text-[9.5px] font-normal text-faint">
                  Вся полка, списки и история
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="menu-item border border-line bg-surface-2/50 px-3 py-2.5"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-accent" />
              <span className="flex-1">
                <span className="block text-[11.5px] font-semibold">
                  Экспорт в Excel / CSV
                </span>
                <span className="block text-[9.5px] font-normal text-faint">
                  Текущий лист с режиссёрами, актёрами и рейтингом
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="menu-item border border-line bg-surface-2/50 px-3 py-2.5"
            >
              <Upload className="h-3.5 w-3.5 text-accent" />
              <span className="flex-1">
                <span className="block text-[11.5px] font-semibold">
                  Импорт из JSON
                </span>
                <span className="block text-[9.5px] font-normal text-faint">
                  {cloud ? "Заменит ваши данные в облаке" : "Заменит текущие данные демо"}
                </span>
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onImport(file);
                event.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={onOpenExcel}
              className="menu-item border border-line bg-surface-2/50 px-3 py-2.5"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-accent" />
              <span className="flex-1">
                <span className="block text-[11.5px] font-semibold">
                  Импорт из Excel
                </span>
                <span className="block text-[9.5px] font-normal text-faint">
                  Выбор столбцов, сверка с TMDb, ручные правки
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenAnimeImport}
              className="menu-item border border-line bg-surface-2/50 px-3 py-2.5"
            >
              <Clapperboard className="h-3.5 w-3.5 text-accent" />
              <span className="flex-1">
                <span className="block text-[11.5px] font-semibold">
                  Импорт аниме
                </span>
                <span className="block text-[9.5px] font-normal text-faint">
                  Anixart по ссылке, файл или список текстом
                </span>
              </span>
            </button>
            <button
              type="button"
              className="menu-item px-3 py-2.5 text-negative hover:bg-negative/10"
              onClick={() => {
                onClose();
                onRequestResetDemo();
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="flex-1">
                <span className="block text-[11.5px] font-semibold">
                  {cloud ? "Удалить мои данные" : "Сбросить демо-данные"}
                </span>
                <span className="block text-[9.5px] font-normal text-negative/70">
                  {cloud
                    ? "Убрать свои тайтлы и списки из облака"
                    : "Вернуть исходные 20 тайтлов"}
                </span>
              </span>
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-line bg-surface-2/50 p-3">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-accent" />
            <p className="text-[11px] font-semibold text-ink">
              {cloud ? "Облачное хранилище" : "Демо-хранилище"}
            </p>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
            {cloud
              ? "Данные хранятся в Supabase и доступны с любого устройства после входа. Это не демо: изменения сразу видны вам и тем, кому открыт доступ."
              : "Сейчас данные лежат в localStorage браузера. Это позволяет попробовать интерфейс без регистрации и сервера. После подключения Supabase та же таблица станет общей для друзей."}
          </p>
          {cloud && (
            <div className="mt-3 rounded-lg border border-line bg-surface p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[10.5px] font-semibold text-ink">
                  <HardDrive className="h-3.5 w-3.5 text-accent" />
                  Память базы
                </span>
                {onRefreshDbUsage && (
                  <button
                    type="button"
                    disabled={dbUsageBusy}
                    onClick={onRefreshDbUsage}
                    className="text-[9.5px] font-semibold text-accent hover:underline disabled:opacity-50"
                  >
                    {dbUsageBusy ? "Считаем…" : "Обновить"}
                  </button>
                )}
              </div>
              {dbUsage ? (
                <>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                    <span className="text-[11px] font-semibold tabular-nums text-ink">
                      {formatBytes(dbUsage.bytes)} из{" "}
                      {formatBytes(dbUsage.limitBytes)}
                    </span>
                    <span className="text-[9.5px] tabular-nums text-faint">
                      {dbUsage.percent}%
                    </span>
                  </div>
                  <ProgressBar
                    value={Math.min(100, dbUsage.percent)}
                    className="mt-1.5 h-1.5"
                  />
                  <p className="mt-1.5 text-[9px] leading-relaxed text-faint">
                    Осталось{" "}
                    {formatBytes(
                      Math.max(0, dbUsage.limitBytes - dbUsage.bytes),
                    )}{" "}
                    до лимита бесплатного тарифа Supabase (500 МБ). В память
                    входят тайтлы, история, списки и профили.
                  </p>
                </>
              ) : (
                <p className="mt-1.5 flex items-center gap-1.5 text-[9.5px] leading-relaxed text-faint">
                  {dbUsageBusy ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Считаем размер базы…
                    </>
                  ) : (
                    "Нажмите «Обновить», чтобы узнать, сколько памяти занято и сколько осталось."
                  )}
                </p>
              )}
            </div>
          )}
          <div className="mt-2 flex items-center gap-1.5 text-[9.5px] text-faint">
            <CloudOff className="h-3 w-3" />
            {cloud
              ? "Без интернета данные не загрузятся"
              : "Нет синхронизации между устройствами"}
          </div>
        </section>

        <div className="flex items-center justify-between border-t border-line pt-3">
          <button
            type="button"
            onClick={onResetSettings}
            className="text-[10px] font-semibold text-faint hover:text-negative"
          >
            Сбросить оформление
          </button>
          <Button size="sm" variant="primary" onClick={onClose}>
            Готово
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
