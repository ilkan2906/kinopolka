"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, RefreshCw } from "lucide-react";
import { Button, Modal } from "./ui";

// Личный код входа. Показываем после регистрации и первого входа, чтобы
// человек сразу сохранил его. Потом код всегда доступен в «Оформлении».
export function LoginCodeModal({
  open,
  onClose,
  code,
  busy,
  error,
  onRegenerate,
}: {
  open: boolean;
  onClose: () => void;
  code: string | null;
  busy?: boolean;
  error?: string | null;
  onRegenerate?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Буфер обмена может быть запрещён — код видно на экране, его можно
      // переписать вручную.
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={
        <span className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-accent" />
          Ваш код входа
        </span>
      }
      description="Дальше входить можно только по этому коду — логин и пароль не понадобятся. Сохраните его в надёжном месте."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onRegenerate && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={onRegenerate}
            >
              <RefreshCw className={busy ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
              Создать новый
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={onClose}>
            Понятно
          </Button>
        </div>
      }
    >
      <div className="space-y-3 px-5 py-4">
        {code ? (
          <>
            <div className="flex items-center justify-center gap-2 rounded-xl border border-accent/30 bg-accent-soft/50 px-4 py-5">
              <span className="font-mono text-[26px] font-semibold tracking-[0.18em] text-ink">
                {code}
              </span>
              <button
                type="button"
                onClick={() => void copy()}
                title="Скопировать код"
                aria-label="Скопировать код"
                className="rounded-md p-1.5 text-faint transition hover:bg-surface hover:text-accent"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-positive" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="text-[10.5px] leading-relaxed text-muted">
              Код не содержит похожих символов (0/O, 1/I/L), поэтому его легко
              переписать. Если код потеряется — на экране входа есть
              «Восстановить по почте».
            </p>
          </>
        ) : (
          <p className="rounded-lg border border-negative/25 bg-negative/10 px-3 py-2.5 text-[11px] leading-relaxed text-negative">
            {error ||
              "Код пока недоступен: вход по коду ещё не настроен на сервере. Добавьте SUPABASE_SECRET_KEY."}
          </p>
        )}
      </div>
    </Modal>
  );
}
