"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Check,
  ChevronsUpDown,
  Cloud,
  CloudOff,
  Eraser,
  Italic,
  List,
  ListOrdered,
  Loader2,
  NotebookPen,
  Strikethrough,
  Underline,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

const NOTES_KEY = "kinopolka.notes.v1";
const NOTES_SCROLL_KEY = "kinopolka.notes.scroll.v1";

const FONT_FAMILIES = [
  { value: "Manrope, sans-serif", label: "Manrope" },
  { value: "Unbounded, sans-serif", label: "Unbounded" },
  { value: "Georgia, serif", label: "Georgia" },
  { value: "'Courier New', monospace", label: "Courier" },
];

const FONT_SIZES = [
  { value: "2", label: "Маленький" },
  { value: "3", label: "Обычный" },
  { value: "4", label: "Крупный" },
  { value: "5", label: "Очень крупный" },
  { value: "6", label: "Заголовок" },
];

function toolbarButtonClass(active = false) {
  return cn(
    "inline-flex h-7 min-w-7 items-center justify-center rounded-md border px-1.5 text-[10.5px] font-semibold transition",
    active
      ? "border-accent/50 bg-accent-soft text-accent"
      : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
  );
}

export function NotesView({
  userId,
  cloud = false,
  loadNote,
  saveNote,
}: {
  userId: string;
  cloud?: boolean;
  loadNote?: (userId: string) => Promise<string | null>;
  saveNote?: (userId: string, html: string) => Promise<boolean>;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRange = useRef<Range | null>(null);
  const saveTimer = useRef<number | null>(null);
  const syncTimer = useRef<number | null>(null);
  const htmlRef = useRef("");
  const dirtyRef = useRef(false);
  const [empty, setEmpty] = useState(true);
  const [saved, setSaved] = useState(false);
  const [syncState, setSyncState] = useState<
    "idle" | "saving" | "synced" | "error"
  >("idle");
  // Скроллинг внутри заметок: длинный текст не растягивает страницу. По
  // умолчанию включён, но его можно выключить и читать заметки целиком.
  const [scrollEnabled, setScrollEnabled] = useState(() => {
    try {
      return (
        window.localStorage.getItem(`${NOTES_SCROLL_KEY}:${userId}`) !== "0"
      );
    } catch {
      return true;
    }
  });
  const storageKey = `${NOTES_KEY}:${userId}`;

  const toggleScroll = () => {
    setScrollEnabled((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem(
          `${NOTES_SCROLL_KEY}:${userId}`,
          next ? "1" : "0",
        );
      } catch {
        // Приватный режим — просто не запоминаем.
      }
      return next;
    });
  };

  useEffect(() => {
    const node = editorRef.current;
    if (!node) return;
    let local = "";
    try {
      local = window.localStorage.getItem(storageKey) ?? "";
    } catch {
      local = "";
    }
    node.innerHTML = local;
    htmlRef.current = local;
    setEmpty(!node.textContent?.trim());
    dirtyRef.current = false;

    if (!loadNote) return;
    let cancelled = false;
    setSyncState("saving");
    void loadNote(userId)
      .then((remote) => {
        if (cancelled) return;
        if (remote === null) {
          // В облаке записи ещё нет, но в браузере может остаться заметка
          // с прошлой версии сайта. Загружаем её в облако, чтобы она не
          // потерялась и появилась на других устройствах.
          if (local.trim() && saveNote) {
            setSyncState("saving");
            void saveNote(userId, local)
              .then((ok) => {
                if (!cancelled) setSyncState(ok ? "synced" : "error");
              })
              .catch(() => {
                if (!cancelled) setSyncState("error");
              });
          } else {
            setSyncState("idle");
          }
          return;
        }
        // Если человек уже начал печатать, пока шла загрузка, не затираем
        // его текст: серверная версия подтянется при следующем открытии.
        if (dirtyRef.current) {
          setSyncState("idle");
          return;
        }
        if (remote !== local) {
          node.innerHTML = remote;
          htmlRef.current = remote;
          setEmpty(!node.textContent?.trim());
          try {
            window.localStorage.setItem(storageKey, remote);
          } catch {
            // Приватный режим — оставляем хотя бы на экране.
          }
        }
        setSyncState("synced");
      })
      .catch(() => {
        if (!cancelled) setSyncState("error");
      });

    return () => {
      cancelled = true;
    };
  }, [storageKey, userId, loadNote, saveNote]);

  useEffect(
    () => () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      if (syncTimer.current !== null) {
        window.clearTimeout(syncTimer.current);
        // Не теряем последние правки при уходе со вкладки: досылаем их сразу.
        if (saveNote && dirtyRef.current) {
          void saveNote(userId, htmlRef.current);
        }
      }
    },
    [saveNote, userId],
  );

  const persist = (html: string) => {
    htmlRef.current = html;
    dirtyRef.current = true;
    try {
      window.localStorage.setItem(storageKey, html);
      setSaved(true);
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => setSaved(false), 1600);
    } catch {
      // Приватный режим или переполнение — заметки просто не сохранятся.
    }

    if (!saveNote) return;
    if (syncTimer.current !== null) window.clearTimeout(syncTimer.current);
    setSyncState("saving");
    syncTimer.current = window.setTimeout(() => {
      syncTimer.current = null;
      void saveNote(userId, html)
        .then((ok) => setSyncState(ok ? "synced" : "error"))
        .catch(() => setSyncState("error"));
    }, 650);
  };

  const saveSelection = () => {
    const selection = window.getSelection();
    const node = editorRef.current;
    if (!selection || selection.rangeCount === 0 || !node) return;
    const range = selection.getRangeAt(0);
    if (node.contains(range.commonAncestorContainer)) {
      savedRange.current = range.cloneRange();
    }
  };

  const restoreSelection = () => {
    const node = editorRef.current;
    const range = savedRange.current;
    if (!node || !range) return;
    node.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  };

  const run = (command: string, value?: string) => {
    restoreSelection();
    document.execCommand(command, false, value);
    const node = editorRef.current;
    if (node) {
      setEmpty(!node.textContent?.trim());
      persist(node.innerHTML);
    }
  };

  const applyFont = (command: "fontName" | "fontSize", value: string) => {
    document.execCommand("styleWithCSS", false, "true");
    run(command, value);
  };

  const clearNotes = () => {
    if (!window.confirm("Очистить все заметки? Это действие нельзя отменить.")) {
      return;
    }
    const node = editorRef.current;
    if (!node) return;
    node.innerHTML = "";
    setEmpty(true);
    persist("");
    node.focus();
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-line bg-surface shadow-soft">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-surface-2/50 px-3 py-2">
          <span className="mr-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-faint">
            <NotebookPen className="h-3.5 w-3.5 text-accent" />
            Заметки
          </span>
          <button
            type="button"
            title="Жирный"
            aria-label="Жирный"
            className={toolbarButtonClass()}
            onMouseDown={(event) => {
              event.preventDefault();
              saveSelection();
            }}
            onClick={() => run("bold")}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Курсив"
            aria-label="Курсив"
            className={toolbarButtonClass()}
            onMouseDown={(event) => {
              event.preventDefault();
              saveSelection();
            }}
            onClick={() => run("italic")}
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Подчёркнутый"
            aria-label="Подчёркнутый"
            className={toolbarButtonClass()}
            onMouseDown={(event) => {
              event.preventDefault();
              saveSelection();
            }}
            onClick={() => run("underline")}
          >
            <Underline className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Зачёркнутый"
            aria-label="Зачёркнутый"
            className={toolbarButtonClass()}
            onMouseDown={(event) => {
              event.preventDefault();
              saveSelection();
            }}
            onClick={() => run("strikeThrough")}
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>
          <span className="mx-1 h-5 w-px bg-line" />
          <button
            type="button"
            title="Маркированный список"
            aria-label="Маркированный список"
            className={toolbarButtonClass()}
            onMouseDown={(event) => {
              event.preventDefault();
              saveSelection();
            }}
            onClick={() => run("insertUnorderedList")}
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Нумерованный список"
            aria-label="Нумерованный список"
            className={toolbarButtonClass()}
            onMouseDown={(event) => {
              event.preventDefault();
              saveSelection();
            }}
            onClick={() => run("insertOrderedList")}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
          <span className="mx-1 h-5 w-px bg-line" />
          <select
            aria-label="Шрифт"
            title="Шрифт"
            className="h-7 rounded-md border border-line bg-surface px-1.5 text-[10.5px] font-medium text-muted"
            defaultValue=""
            onMouseDown={saveSelection}
            onChange={(event) => {
              if (event.target.value) applyFont("fontName", event.target.value);
              event.target.value = "";
            }}
          >
            <option value="">Шрифт</option>
            {FONT_FAMILIES.map((font) => (
              <option key={font.value} value={font.value}>
                {font.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Размер шрифта"
            title="Размер шрифта"
            className="h-7 rounded-md border border-line bg-surface px-1.5 text-[10.5px] font-medium text-muted"
            defaultValue=""
            onMouseDown={saveSelection}
            onChange={(event) => {
              if (event.target.value) applyFont("fontSize", event.target.value);
              event.target.value = "";
            }}
          >
            <option value="">Размер</option>
            {FONT_SIZES.map((size) => (
              <option key={size.value} value={size.value}>
                {size.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            title="Убрать форматирование"
            aria-label="Убрать форматирование"
            className={cn(toolbarButtonClass(), "ml-auto")}
            onMouseDown={(event) => {
              event.preventDefault();
              saveSelection();
            }}
            onClick={() => run("removeFormat")}
          >
            <Eraser className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="relative">
          {empty && (
            <p className="pointer-events-none absolute left-5 top-4 text-[12.5px] leading-relaxed text-faint">
              Пишите здесь: планы на вечер, мысли о фильме, список «пересмотреть».
              Форматирование сохраняется автоматически.
            </p>
          )}
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Личные заметки"
            className={cn(
              "notes-editor min-h-[340px] px-5 py-4 text-[12.5px] leading-relaxed text-ink outline-none focus:bg-surface-2/20",
              scrollEnabled && "max-h-[55vh] overflow-y-auto",
            )}
            onInput={(event) => {
              const node = event.currentTarget;
              setEmpty(!node.textContent?.trim());
              persist(node.innerHTML);
            }}
            onKeyUp={saveSelection}
            onMouseUp={saveSelection}
            onBlur={saveSelection}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2/40 px-4 py-2.5 text-[10px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            {cloud ? (
              syncState === "error" ? (
                <>
                  <CloudOff className="h-3 w-3 text-negative" />
                  Не удалось сохранить в облако — черновик остался в браузере
                </>
              ) : syncState === "saving" ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-accent" />
                  Сохраняем в облако…
                </>
              ) : saved || syncState === "synced" ? (
                <>
                  <Check className="h-3 w-3 text-positive" />
                  Сохранено в облаке — видно на всех устройствах
                </>
              ) : (
                <>
                  <Cloud className="h-3 w-3 text-accent" />
                  Заметки синхронизируются между устройствами
                </>
              )
            ) : saved ? (
              <>
                <Check className="h-3 w-3 text-positive" />
                Сохранено в этом браузере
              </>
            ) : (
              "Заметки видны только вам · демо-режим"
            )}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleScroll}
              aria-pressed={scrollEnabled}
              title={
                scrollEnabled
                  ? "Выключить прокрутку: заметки будут растягиваться"
                  : "Включить прокрутку для длинного текста"
              }
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition",
                scrollEnabled
                  ? "border-accent/40 bg-accent-soft/50 text-accent"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <ChevronsUpDown className="h-3 w-3" />
              {scrollEnabled ? "Скроллинг вкл." : "Скроллинг выкл."}
            </button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-[10.5px] text-negative hover:bg-negative/10"
              onClick={clearNotes}
            >
              <Eraser className="h-3 w-3" />
              Очистить
            </Button>
          </div>
        </div>
      </div>

      <p className="px-1 text-[9.5px] leading-relaxed text-faint">
        {cloud
          ? "В облаке заметки привязаны к вашему аккаунту: их видно на любом устройстве после входа, но не другим участникам полки. Автосохранение срабатывает через мгновение после ввода, а при уходе со вкладки последние правки досылаются сразу."
          : "В демо-режиме заметки хранятся в localStorage этого браузера: они не попадают в облако и не переносятся на другое устройство. В облачном режиме они синхронизируются между устройствами."}
      </p>
    </div>
  );
}
