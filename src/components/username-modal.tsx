"use client";

import { useState } from "react";
import { AtSign, Loader2 } from "lucide-react";
import { Button, Modal } from "./ui";

export function UsernameModal({
  open,
  onClose,
  currentUsername,
  targetName,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  currentUsername?: string;
  targetName?: string;
  onSubmit: (username: string) => Promise<{ error: string | null }>;
}) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const clean = username.trim().toLowerCase().replace(/^@/, "");
    if (!clean) {
      setError("Введите новый логин.");
      return;
    }
    if (!/^[a-z0-9_.-]{3,24}$/.test(clean)) {
      setError(
        "Логин: 3–24 символа, только латинские буквы, цифры, точка, дефис или подчёркивание.",
      );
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
          <AtSign className="h-4 w-4 text-accent" />
          {targetName ? `Логин: ${targetName}` : "Сменить логин"}
        </span>
      }
      description="Логин виден рядом с почтой. По нему тоже можно войти — вместо почты."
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
            Сохранить логин
          </Button>
        </>
      }
    >
      <div className="space-y-3 px-5 py-4">
        <p className="rounded-lg border border-line bg-surface-2/50 px-2.5 py-2 text-[10px] text-muted">
          Сейчас:{" "}
          <span className="font-semibold text-ink">
            {currentUsername ? `@${currentUsername}` : "логин не задан"}
          </span>
        </p>
        <label className="block">
          <span className="label">Новый логин</span>
          <div className="relative">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] text-faint">
              @
            </span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="nickname"
              autoComplete="username"
              autoFocus
              maxLength={24}
              onKeyDown={(event) => {
                if (event.key === "Enter") void submit();
              }}
              className="field pl-6"
            />
          </div>
        </label>
        {error && (
          <p className="rounded-lg border border-negative/25 bg-negative/10 px-2.5 py-2 text-[10.5px] leading-relaxed text-negative">
            {error}
          </p>
        )}
        <p className="text-[9.5px] leading-relaxed text-faint">
          Логин должен быть уникальным. После смены вход по старому логину
          перестанет работать, почта и пароль останутся прежними.
        </p>
      </div>
    </Modal>
  );
}
