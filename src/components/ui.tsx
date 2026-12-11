"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { User } from "@/lib/types";

type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "danger";
type ButtonSize = "sm" | "md" | "lg" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-ink hover:bg-accent-strong border border-transparent shadow-[0_8px_24px_-12px_var(--accent)]",
  secondary:
    "bg-surface-3 text-ink hover:bg-line-strong border border-line",
  ghost: "bg-transparent text-muted hover:bg-surface-3 hover:text-ink border border-transparent",
  outline:
    "bg-transparent text-ink hover:bg-surface-3 border border-line-strong",
  danger:
    "bg-negative/10 text-negative hover:bg-negative/20 border border-negative/20",
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[12.5px] rounded-lg gap-1.5",
  md: "h-10 px-4 text-[13.5px] rounded-xl gap-2",
  lg: "h-11 px-5 text-sm rounded-xl gap-2",
  icon: "h-9 w-9 rounded-lg",
};

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex select-none items-center justify-center font-semibold transition-all duration-150 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45",
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    />
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: ButtonVariant;
  size?: "sm" | "md";
}

export function IconButton({
  label,
  variant = "ghost",
  size = "md",
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg font-semibold transition-all duration-150 active:scale-95 disabled:pointer-events-none disabled:opacity-45",
        buttonVariants[variant],
        size === "sm" ? "h-7 w-7" : "h-9 w-9",
        className,
      )}
      {...props}
    />
  );
}

export function Avatar({
  user,
  size = 28,
  className,
  ring = false,
}: {
  user: User;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold text-[#14110c]",
        ring && "ring-2 ring-surface",
        className,
      )}
      style={{
        width: size,
        height: size,
        background: user.color,
        fontSize: Math.max(10, size * 0.38),
      }}
      title={`${user.name} · ${user.role}`}
    >
      {user.initials}
    </span>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "positive" | "negative" | "blue" | "violet";
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "bg-surface-3 text-muted border-line",
    accent: "bg-accent-soft text-accent border-accent/20",
    positive: "bg-positive/10 text-positive border-positive/20",
    negative: "bg-negative/10 text-negative border-negative/20",
    blue: "bg-[#6ea8fe]/10 text-[#6ea8fe] border-[#6ea8fe]/20",
    violet: "bg-[#9b8cff]/10 text-[#9b8cff] border-[#9b8cff]/20",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold leading-4",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const emptySubscribe = () => () => {};

function useMount() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

// Несколько окон могут быть открыты одновременно (например, настройки и
// импорт Excel). Раньше каждое окно при закрытии возвращало свой сохранённый
// overflow, из-за чего страница иногда навсегда оставалась без прокрутки.
// Считаем открытые окна и снимаем блокировку только у последнего.
let overlayCount = 0;
let savedBodyOverflow: string | null = null;

function useOverlay(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    if (overlayCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
    }
    overlayCount += 1;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      overlayCount = Math.max(0, overlayCount - 1);
      if (overlayCount === 0) {
        document.body.style.overflow = savedBodyOverflow ?? "";
        savedBodyOverflow = null;
      }
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
}

const modalSizes = {
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-3xl",
  xl: "max-w-5xl",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  contentClassName,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof modalSizes;
  contentClassName?: string;
}) {
  const mounted = useMount();
  useOverlay(open, onClose);
  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div
        className="animate-fade-in absolute inset-0 bg-black/65 backdrop-blur-[3px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "animate-pop-in relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-pop sm:rounded-2xl",
          modalSizes[size],
        )}
      >
        {(title || description) && (
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
            <div className="min-w-0">
              {title && (
                <h2 className="font-display text-[17px] font-medium leading-snug tracking-tight text-ink">
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                  {description}
                </p>
              )}
            </div>
            <IconButton label="Закрыть" onClick={onClose} size="sm">
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        )}
        <div className={cn("min-h-0 flex-1 overflow-y-auto", contentClassName)}>
          {children}
        </div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-line bg-surface-2/60 px-5 py-3 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({
  open,
  onClose,
  children,
  title,
  subtitle,
  footer,
  width = "max-w-[480px]",
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: ReactNode;
  subtitle?: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  const mounted = useMount();
  useOverlay(open, onClose);
  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[60]">
      <div
        className="animate-fade-in absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "animate-slide-right absolute inset-y-0 right-0 flex w-full flex-col border-l border-line bg-surface shadow-pop",
          width,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            {title && (
              <h2 className="font-display text-[16px] font-medium tracking-tight text-ink">
                {title}
              </h2>
            )}
            {subtitle && (
              <div className="mt-0.5 text-[12px] text-muted">{subtitle}</div>
            )}
          </div>
          <IconButton label="Закрыть" onClick={onClose} size="sm">
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface-2/60 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function Popover({
  trigger,
  children,
  align = "end",
  width = 240,
  panelClassName,
  anchorClassName,
}: {
  trigger: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: "start" | "end" | "center";
  width?: number;
  panelClassName?: string;
  anchorClassName?: string;
}) {
  const mounted = useMount();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, width });
  const anchorRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const update = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const panelWidth = Math.min(width, vw - margin * 2);
    let left = rect.left;
    if (align === "end") left = rect.right - panelWidth;
    if (align === "center") left = rect.left + rect.width / 2 - panelWidth / 2;
    left = Math.min(Math.max(left, margin), vw - panelWidth - margin);

    const panelHeight = panelRef.current?.offsetHeight ?? 240;
    let top = rect.bottom + 8;
    if (top + panelHeight > vh - margin) {
      const above = rect.top - panelHeight - 8;
      top = above >= margin ? above : Math.min(top, vh - panelHeight - margin);
    }
    top = Math.max(top, margin);
    setPos({ top, left, width: panelWidth });
  }, [align, width]);

  useLayoutEffect(() => {
    if (!open) return;
    update();
    const frame = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(frame);
  }, [open, update]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    // Прокрутка внутри самого окна фильтров не должна пересчитывать его
    // положение: иначе длинный список (актёры, компании) при скролле
    // «подбрасывает» всё окно вверх. Реагируем только на прокрутку страницы.
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      update();
    };
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", onScroll, true);
    // Если содержимое окна изменило высоту (раскрыли раздел), поправляем
    // позицию один раз, а не на каждый кадр прокрутки.
    const panel = panelRef.current;
    const observer =
      panel && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => update())
        : null;
    if (panel && observer) observer.observe(panel);
    return () => {
      observer?.disconnect();
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, update]);

  return (
    <>
      <span
        ref={anchorRef}
        className={cn("inline-flex", anchorClassName)}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        {trigger}
      </span>
      {mounted && open
        ? createPortal(
            <div
              ref={panelRef}
              role="dialog"
              className={cn(
                "animate-pop-in fixed z-[70] overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-pop",
                panelClassName,
              )}
              style={{
                top: pos.top,
                left: pos.left,
                width: pos.width,
                maxHeight: "calc(100dvh - 24px)",
              }}
              onClick={(event) => event.stopPropagation()}
            >
              {typeof children === "function" ? children(close) : children}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export interface MenuOption {
  value: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  color?: string;
}

export function MenuSelect({
  value,
  options,
  onChange,
  trigger,
  width = 210,
  align = "start",
}: {
  value: string;
  options: MenuOption[];
  onChange: (value: string) => void;
  trigger: ReactNode;
  width?: number;
  align?: "start" | "end" | "center";
}) {
  return (
    <Popover trigger={trigger} width={width} align={align} panelClassName="p-1.5">
      {(close) => (
        <div className="space-y-0.5">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              className="menu-item"
              data-active={option.value === value}
              onClick={() => {
                onChange(option.value);
                close();
              }}
            >
              {option.icon ? (
                <span className="shrink-0">{option.icon}</span>
              ) : option.color ? (
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: option.color }}
                />
              ) : null}
              <span className="flex-1 truncate">{option.label}</span>
              {option.hint && (
                <span className="text-[10.5px] text-faint">{option.hint}</span>
              )}
              {option.value === value && (
                <Check className="h-3.5 w-3.5 shrink-0 text-accent" />
              )}
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-ink">{label}</span>
        {description && (
          <span className="mt-0.5 block text-[11.5px] leading-snug text-muted">
            {description}
          </span>
        )}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-[22px] w-[38px] shrink-0 rounded-full border transition-colors",
          checked
            ? "border-accent/40 bg-accent"
            : "border-line-strong bg-surface-3",
        )}
      >
        <span
          className={cn(
            "absolute top-[2px] h-4 w-4 rounded-full bg-white shadow transition-all",
            checked ? "left-[18px]" : "left-[2px]",
          )}
        />
      </button>
    </label>
  );
}

export function ProgressBar({
  value,
  className,
  barClassName,
}: {
  value: number;
  className?: string;
  barClassName?: string;
}) {
  return (
    <div
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-surface-3",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full bg-accent transition-[width] duration-500",
          barClassName,
        )}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-16 text-center",
        className,
      )}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-surface-2 text-accent">
        {icon}
      </div>
      <h3 className="font-display text-[16px] font-medium tracking-tight text-ink">
        {title}
      </h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

const ToastContext = createContext<(message: string, tone?: ToastTone) => void>(
  () => {},
);

export function useToast() {
  return useContext(ToastContext);
}

const toastIcons = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
};

const toastColors = {
  success: "text-positive",
  error: "text-negative",
  info: "text-accent",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const show = useCallback((message: string, tone: ToastTone = "success") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[min(360px,calc(100vw-32px))] flex-col gap-2">
        {toasts.map((toast) => {
          const Icon = toastIcons[toast.tone];
          return (
            <div
              key={toast.id}
              className="animate-toast-in pointer-events-auto flex items-start gap-2.5 rounded-xl border border-line bg-surface/95 px-3.5 py-3 shadow-pop backdrop-blur"
            >
              <Icon
                className={cn("mt-0.5 h-4 w-4 shrink-0", toastColors[toast.tone])}
              />
              <p className="flex-1 text-[12.5px] font-medium leading-snug text-ink">
                {toast.message}
              </p>
              <button
                type="button"
                aria-label="Скрыть"
                className="text-faint transition hover:text-ink"
                onClick={() =>
                  setToasts((prev) =>
                    prev.filter((item) => item.id !== toast.id),
                  )
                }
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-faint">
      {children}
    </kbd>
  );
}
