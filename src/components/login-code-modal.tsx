"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, KeyRound, QrCode, RefreshCw } from "lucide-react";
import { Button, Modal } from "./ui";

// Личный код входа. Показываем после регистрации и при открытии профиля,
// чтобы человек сразу сохранил его. Пока код дальнейший вход — только по нему.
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
  // Храним и код, для которого нарисован QR: пока рисунок не готов, старый
  // не показываем.
  const [qr, setQr] = useState<{ code: string; url: string } | null>(null);

  // QR содержит ссылку вида «сайт/?code=XXXX-XXXX». Отсканировали камерой
  // телефона — сайт сразу входит по коду, без ввода восьми символов.
  useEffect(() => {
    if (!open || !code) return;
    let cancelled = false;
    const link = `${window.location.origin}/?code=${encodeURIComponent(code)}`;
    void (async () => {
      try {
        const url = await QRCode.toDataURL(link, {
          margin: 1,
          width: 240,
          errorCorrectionLevel: "M",
          color: { dark: "#000000", light: "#ffffff" },
        });
        if (!cancelled) setQr({ code, url });
      } catch {
        if (!cancelled) setQr(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, code]);

  const qrUrl = qr && qr.code === code ? qr.url : null;

  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Буфер обмена может быть запрещён — код виден на экране, его можно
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
            <div className="flex items-center justify-center gap-2 rounded-xl border border-accent/30 bg-accent-soft/50 px-4 py-4">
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

            {qrUrl && (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface-2/40 p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                  <QrCode className="h-3.5 w-3.5 text-accent" />
                  Вход по QR-коду
                </p>
                {/* QR должен быть чёрным по белому — при смене темы не менять */}
                {/* eslint-disable-next-line @next/next/no-img-element -- QR рисуется в data-URL */}
                <img
                  src={qrUrl}
                  alt="QR-код для входа"
                  width={192}
                  height={192}
                  className="h-[192px] w-[192px] rounded-lg bg-white p-1"
                />
                <p className="max-w-[280px] text-center text-[10px] leading-relaxed text-muted">
                  Наведите камеру телефона и откройте ссылку — сайт войдёт под
                  вами сам. Никому не пересылайте: этот QR заменяет код.
                </p>
              </div>
            )}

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
