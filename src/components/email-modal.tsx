"use client";

import { useState } from "react";
import { AtSign, Loader2, Mail } from "lucide-react";
import { Button, Modal } from "./ui";

export function EmailModal({
  open,
  onClose,
  currentEmail,
  targetName,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  currentEmail?: string;
  targetName?: string;
  onSubmit: (email: string) => Promise<{ error: string | null }>;
}) {
  const [email, setEmail] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const clean = email.trim().toLowerCase();
    if (!clean) {
      setError("Введите новую почту.");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
      setError("Почта выглядит неправильно. Пример: name@mail.ru");
      return;
    }
    if (clean !== repeat.trim().toLowerCase()) {
      setError("Почты не совпадают. Проверьте обе строки.");
      return;
    }
    if (currentEmail && clean === currentEmail.trim().toLowerCase()) {
      setError("Это уже текущая почта.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await onSubmit(clean);
      if (result.error) {
        setError(result.error);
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
          <Mail className="h-4 w-4 text-accent" />
          {targetName ? `Почта: ${targetName}` : "Сменить почту"}
        </span>
      }
      description={
        targetName
          ? "Почта меняется сразу: человек сможет войти по новой почте или своему логину."
          : "После смены входите по новой почте или логину. Пароль остаётся прежним."
      }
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
              <AtSign className="h-3.5 w-3.5" />
            )}
            Сохранить почту
          </Button>
        </>
      }
    >
      <div className="space-y-3 px-5 py-4">
        {currentEmail && (
          <p className="rounded-lg border border-line bg-surface-2/50 px-2.5 py-2 text-[10px] text-muted">
            Сейчас: <span className="font-semibold text-ink">{currentEmail}</span>
          </p>
        )}
        <label className="block">
          <span className="label">Новая почта</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@mail.ru"
            autoComplete="email"
            autoFocus
            className="field"
          />
        </label>
        <label className="block">
          <span className="label">Повторите почту</span>
          <input
            type="email"
            value={repeat}
            onChange={(event) => setRepeat(event.target.value)}
            placeholder="name@mail.ru"
            autoComplete="email"
            onKeyDown={(event) => {
              if (event.key === "Enter") void submit();
            }}
            className="field"
          />
        </label>
        {error && (
          <p className="rounded-lg border border-negative/25 bg-negative/10 px-2.5 py-2 text-[10.5px] leading-relaxed text-negative">
            {error}
          </p>
        )}
        <p className="text-[9.5px] leading-relaxed text-faint">
          Почта нужна для входа и восстановления пароля. Если включено
          подтверждение, сервис может попросить открыть письмо.
        </p>
      </div>
    </Modal>
  );
}
