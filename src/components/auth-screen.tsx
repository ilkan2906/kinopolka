"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Clapperboard,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Button } from "./ui";
import type { CloudSignUpInput } from "@/lib/cloud-store";

type Mode = "code" | "login" | "register" | "reset" | "confirm" | "recover";

export function AuthScreen({
  signIn,
  signInWithCode,
  signUp,
  verifySignup,
  resendConfirmation,
  requestPasswordReset,
  sendLoginLink,
}: {
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInWithCode?: (code: string) => Promise<{ error: string | null }>;
  signUp: (
    input: CloudSignUpInput,
  ) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  verifySignup?: (
    email: string,
    token: string,
  ) => Promise<{ error: string | null }>;
  resendConfirmation?: (email: string) => Promise<{ error: string | null }>;
  requestPasswordReset?: (
    email: string,
  ) => Promise<{ error: string | null }>;
  sendLoginLink?: (email: string) => Promise<{ error: string | null }>;
}) {
  const [mode, setMode] = useState<Mode>("code");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [inviteCode, setInviteCode] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get("invite") ?? "";
    } catch {
      return "";
    }
  });
  const [listInvite] = useState(() => {
    try {
      return Boolean(new URLSearchParams(window.location.search).get("list"));
    } catch {
      return false;
    }
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const autoLoginTried = useRef(false);

  // QR-код из профиля ведёт на «сайт/?code=XXXX-XXXX». Такой адрес сразу
  // пробуем превратить в вход: человеку ничего вводить не нужно.
  useEffect(() => {
    if (autoLoginTried.current) return;
    const raw = new URLSearchParams(window.location.search).get("code")?.trim();
    if (!raw) return;
    autoLoginTried.current = true;
    void (async () => {
      setMode("code");
      setCode(raw.toUpperCase());
      if (!signInWithCode) return;
      setBusy(true);
      const result = await signInWithCode(raw);
      if (result.error) {
        setError(result.error);
        setBusy(false);
        return;
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("code");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    })();
  }, [signInWithCode]);

  const backToLogin = () => {
    setMode("code");
    setCode("");
    setError("");
    setNotice("");
  };

  const sendCodeAgain = async () => {
    if (!resendConfirmation) {
      setError("Повторная отправка доступна только в облачном режиме.");
      return;
    }
    if (!email.trim()) {
      setError("Укажите почту, на которую регистрировались.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await resendConfirmation(email);
      if (result.error) {
        setError(result.error);
        return;
      }
      setNotice("Письмо отправлено ещё раз. Проверьте почту и папку «Спам».");
    } finally {
      setBusy(false);
    }
  };

  // Вход по ссылке из письма: пароль не нужен, подходит, если он забыт или
  // если человек заходит с чужого устройства.
  const sendLoginLinkNow = async () => {
    if (!sendLoginLink) {
      setError("Вход по ссылке доступен только в облачном режиме.");
      return;
    }
    const value = email.trim();
    if (!value.includes("@")) {
      setError("Сначала укажите почту, на которую зарегистрирован аккаунт.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await sendLoginLink(value);
      if (result.error) {
        setError(result.error);
        return;
      }
      setNotice(
        "Ссылка для входа отправлена на почту. Откройте письмо и нажмите «Войти».",
      );
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (mode === "confirm") {
        if (!verifySignup) {
          setError("Подтверждение кодом доступно только в облачном режиме.");
          return;
        }
        if (!code.trim()) {
          setError("Введите код из письма.");
          return;
        }
        const result = await verifySignup(email, code);
        if (result.error) {
          setError(result.error);
          return;
        }
        setNotice("Почта подтверждена. Теперь войдите с паролем.");
        setMode("login");
        setPassword("");
        setCode("");
        return;
      }
      if (mode === "code") {
        if (!signInWithCode) {
          setError("Вход по коду доступен только в облачном режиме.");
          return;
        }
        if (!code.trim()) {
          setError("Введите код входа.");
          return;
        }
        const result = await signInWithCode(code);
        if (result.error) setError(result.error);
        return;
      }
      if (mode === "recover") {
        await sendLoginLinkNow();
        return;
      }
      if (mode === "reset") {
        if (!requestPasswordReset) {
          setError("Сброс пароля доступен только в облачном режиме.");
          return;
        }
        const result = await requestPasswordReset(email);
        if (result.error) {
          setError(result.error);
          return;
        }
        setNotice(
          "Письмо для сброса пароля отправлено. Проверьте почту и перейдите по ссылке.",
        );
        setMode("login");
        return;
      }
      if (mode === "login") {
        const result = await signIn(email, password);
        if (result.error) setError(result.error);
      } else {
        if (!name.trim()) {
          setError("Напишите, как вас зовут.");
          return;
        }
        if (!username.trim()) {
          setError("Придумайте логин — по нему вы будете входить.");
          return;
        }
        if (!email.trim()) {
          setError("Укажите почту — по ней вы будете входить.");
          return;
        }
        const result = await signUp({
          name,
          username,
          email,
          password,
          inviteCode,
        });
        if (result.error) {
          setError(result.error);
          return;
        }
        if (result.needsConfirmation) {
          setNotice(
            "Аккаунт создан. Мы отправили письмо — подтвердите почту по ссылке в нём, затем войдите.",
          );
          setMode("confirm");
          setPassword("");
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-canvas px-4 py-10">
      <div
        className="pointer-events-none absolute -left-40 top-1/4 h-[520px] w-[520px] rounded-full opacity-30 blur-3xl"
        style={{ background: "var(--accent)" }}
      />
      <div
        className="pointer-events-none absolute -right-32 bottom-0 h-[420px] w-[420px] rounded-full opacity-20 blur-3xl"
        style={{ background: "#5fd1c5" }}
      />

      <div className="relative grid w-full max-w-[900px] overflow-hidden rounded-3xl border border-line bg-surface/80 shadow-pop backdrop-blur-xl md:grid-cols-[1.05fr_0.95fr]">
        <div className="hidden flex-col justify-between border-r border-line bg-surface-2/50 p-8 md:flex">
          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent/25 bg-accent-soft text-accent">
                <Clapperboard className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-[17px] font-semibold text-ink">
                  КиноПолка
                </p>
                <p className="text-[9.5px] uppercase tracking-[0.18em] text-faint">
                  ваша фильмотека
                </p>
              </div>
            </div>
            <h1 className="mt-10 font-display text-[28px] font-medium leading-tight text-ink">
              Личная полка
              <br />
              для вас и друзей
            </h1>
            <p className="mt-3 max-w-[300px] text-[12px] leading-relaxed text-muted">
              Каждый ведёт свой лист. Тайтлы друзей видны только с разрешения
              главного владельца, списки — только тем, кого пригласил их
              владелец.
            </p>
          </div>

          <div className="space-y-3">
            {[
              "Свои фильмы, сериалы и коллекции",
              "Чужие тайтлы — только по разрешению",
              "Роли: владелец, редактор, читатель",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2 text-[11px] text-muted">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent" />
                {item}
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {listInvite && (mode === "register" || mode === "login") && (
            <div className="mb-4 rounded-xl border border-accent/25 bg-accent-soft/50 px-3 py-2.5 text-[10.5px] leading-relaxed text-muted">
              <span className="font-semibold text-ink">Вас пригласили в список.</span>{" "}
              Войдите или зарегистрируйтесь — после этого отправим заявку, и
              владелец полки откроет доступ. Свой лист останется личным.
            </div>
          )}
          {(mode === "register" || mode === "code" || mode === "login") && (
            <div className="mb-6 flex rounded-xl border border-line bg-surface-2 p-1">
              {(
                [
                  { value: "register", label: "Регистрация" },
                  { value: "login", label: "Вход" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setMode(option.value === "login" ? "code" : "register");
                    setError("");
                    setNotice("");
                  }}
                  className={
                    (option.value === "login" ? mode !== "register" : mode === "register")
                      ? "flex-1 rounded-lg bg-surface px-3 py-2 text-[11.5px] font-semibold text-ink shadow-sm"
                      : "flex-1 rounded-lg px-3 py-2 text-[11.5px] font-semibold text-faint transition hover:text-ink"
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}

          <div className="mb-5">
            {mode !== "code" && mode !== "login" && mode !== "register" && (
              <button
                type="button"
                onClick={backToLogin}
                className="mb-4 inline-flex items-center gap-1 text-[10.5px] font-semibold text-faint transition hover:text-accent"
              >
                ← Назад ко входу
              </button>
            )}
            <h2 className="font-display text-[20px] font-medium text-ink">
              {mode === "register"
                ? "Присоединиться к полке"
                : mode === "code"
                  ? "Вход по коду"
                  : mode === "recover"
                    ? "Восстановление кода"
                    : mode === "reset"
                      ? "Сброс пароля"
                      : mode === "confirm"
                        ? "Подтвердите почту"
                        : "Вход по паролю"}
            </h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {mode === "register"
                ? "Первый аккаунт становится владельцем полки. Друзьям нужен код приглашения."
                : mode === "code"
                  ? "Введите личный код входа — логин, почта и пароль не нужны. Код показывается в профиле после первого входа."
                  : mode === "recover"
                    ? "Укажите почту аккаунта — пришлём ссылку для входа. После входа личный код снова будет виден в профиле."
                    : mode === "reset"
                      ? "Укажите почту аккаунта — пришлём ссылку для установки нового пароля."
                      : mode === "confirm"
                        ? `Мы отправили письмо на ${email || "вашу почту"}. Откройте его и нажмите ссылку подтверждения. Если в письме есть код, его тоже можно ввести ниже. В России Gmail иногда задерживает письма: проверьте «Спам» и «Промоакции» и подождите 1–2 минуты.`
                        : "Вход по почте и паролю. Обычно достаточно личного кода — он быстрее."}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-3">
            {mode === "register" && (
              <label className="block">
                <span className="label">Как вас зовут</span>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Имя"
                    className="field pl-8"
                    autoComplete="name"
                    maxLength={40}
                  />
                </div>
              </label>
            )}

            {mode === "register" && (
              <label className="block">
                <span className="label">Логин для входа</span>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                  <input
                    value={username}
                    onChange={(event) =>
                      setUsername(event.target.value.toLowerCase())
                    }
                    placeholder="например, ilnaz"
                    className="field pl-8"
                    autoComplete="username"
                    maxLength={24}
                    minLength={3}
                    pattern="[a-z0-9_.\-]{3,24}"
                    required
                  />
                </div>
                <span className="mt-1 block text-[9.5px] leading-relaxed text-faint">
                  Латинские буквы, цифры, точка, дефис или подчёркивание. По
                  логину или почте можно будет войти.
                </span>
              </label>
            )}

            {(mode === "register" ||
              mode === "login" ||
              mode === "reset" ||
              mode === "recover") && (
              <label className="block">
                <span className="label">
                  {mode === "login" ? "Почта или логин" : "Электронная почта"}
                </span>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                  <input
                    type={mode === "login" ? "text" : "email"}
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder={
                      mode === "login"
                        ? "you@example.com или логин"
                        : "you@example.com"
                    }
                    className="field pl-8"
                    autoComplete={mode === "login" ? "username" : "email"}
                  />
                </div>
              </label>
            )}

            {mode === "code" && (
              <div className="space-y-2">
                <label className="block">
                  <span className="label">Код входа</span>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                    <input
                      value={code}
                      onChange={(event) => {
                        setCode(event.target.value.toUpperCase());
                        if (error) setError("");
                      }}
                      placeholder="XXXX-XXXX"
                      className="field pl-8 font-mono uppercase tracking-[0.18em]"
                      autoComplete="one-time-code"
                      autoFocus
                      maxLength={12}
                    />
                  </div>
                  <span className="mt-1 block text-[9.5px] leading-relaxed text-faint">
                    Это личный код из профиля, а не код подтверждения почты.
                    Дефис можно не вводить. Или откройте сайт камерой телефона
                    по QR-коду из профиля — вход произойдёт сам.
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("recover");
                      setError("");
                      setNotice("");
                    }}
                    className="text-accent hover:underline"
                  >
                    Забыли код? Восстановить по почте
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setError("");
                      setNotice("");
                    }}
                    className="text-faint transition hover:text-ink"
                  >
                    Войти по логину и паролю
                  </button>
                </div>
              </div>
            )}

            {(mode === "register" || mode === "login") && (
              <label className="block">
                <span className="label">Пароль</span>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Минимум 6 символов"
                    className="field pl-8 pr-9"
                    autoComplete={
                      mode === "register" ? "new-password" : "current-password"
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    title={showPassword ? "Скрыть пароль" : "Показать пароль"}
                    aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint transition hover:text-ink"
                  >
                    {showPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                {mode === "login" && requestPasswordReset && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("reset");
                      setError("");
                      setNotice("");
                    }}
                    className="mt-1 text-[10px] font-semibold text-accent hover:underline"
                  >
                    Забыли пароль?
                  </button>
                )}
              </label>
            )}

            {mode === "login" && sendLoginLink && (
              <button
                type="button"
                onClick={() => void sendLoginLinkNow()}
                disabled={busy}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 py-2 text-[11px] font-semibold text-muted transition hover:border-accent/40 hover:text-accent disabled:opacity-60"
              >
                <Mail className="h-3.5 w-3.5" />
                Войти по ссылке из письма
              </button>
            )}

            {mode === "confirm" && (
              <div className="space-y-2">
                <label className="block">
                  <span className="label">Код из письма — если он есть</span>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                    <input
                      value={code}
                      onChange={(event) => {
                        setCode(event.target.value);
                        if (error) setError("");
                      }}
                      placeholder="Например, 123456"
                      className="field pl-8 font-mono tracking-[0.12em]"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      maxLength={12}
                    />
                  </div>
                  <span className="mt-1 block text-[9.5px] leading-relaxed text-faint">
                    Если в письме только ссылка — просто нажмите её. Код нужен,
                    только когда он есть в письме. Письма Gmail в России иногда
                    приходят с задержкой или попадают в «Спам» и «Промоакции»:
                    проверьте эти папки, подождите 1–2 минуты и при
                    необходимости нажмите «Отправить письмо ещё раз».
                  </span>
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendCodeAgain()}
                  className="text-[10px] font-semibold text-accent hover:underline disabled:opacity-60"
                >
                  Отправить письмо ещё раз
                </button>
              </div>
            )}

            {mode === "register" && (
              <label className="block">
                <span className="label">Код приглашения — если он у вас есть</span>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                  <input
                    value={inviteCode}
                    onChange={(event) => setInviteCode(event.target.value)}
                    placeholder="Можно оставить пустым"
                    className="field pl-8 font-mono text-[11px]"
                    autoComplete="off"
                  />
                </div>
                <span className="mt-1 block text-[9.5px] leading-relaxed text-faint">
                  Первый зарегистрированный становится главным владельцем — код
                  ему не нужен. Остальным код присылает владелец полки.
                </span>
                <span className="mt-1 block rounded-lg border border-positive/20 bg-positive/5 px-2 py-1.5 text-[9.5px] leading-relaxed text-muted">
                  Письмо с кодом подтверждения не нужно: аккаунт активируется
                  сразу после регистрации.
                </span>
              </label>
            )}

            {error && (
              <p className="rounded-lg border border-negative/25 bg-negative/10 px-2.5 py-2 text-[11px] leading-relaxed text-negative">
                {error}
              </p>
            )}
            {notice && (
              <p className="rounded-lg border border-positive/25 bg-positive/10 px-2.5 py-2 text-[11px] leading-relaxed text-positive">
                {notice}
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full"
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              {mode === "register"
                ? "Создать аккаунт"
                : mode === "code"
                  ? "Войти по коду"
                  : mode === "recover"
                    ? "Отправить ссылку"
                    : mode === "reset"
                      ? "Отправить письмо"
                      : mode === "confirm"
                        ? "Подтвердить почту"
                        : "Войти"}
            </Button>
          </form>

          <p className="mt-5 text-center text-[10px] leading-relaxed text-faint">
            {mode === "register"
              ? "Уже есть аккаунт? Переключитесь на «Вход»."
              : mode === "code"
                ? "Код хранится в профиле. Потеряли доступ — восстановите по почте."
                : mode === "recover"
                  ? "Вспомнили код? Вернитесь на «Вход»."
                  : mode === "reset"
                    ? "Вспомнили пароль? Вернитесь на «Вход»."
                    : mode === "confirm"
                      ? "Код не пришёл? Проверьте «Спам» или вернитесь на «Вход» и попробуйте позже."
                      : "Нет аккаунта? Попросите владельца полки прислать ссылку-приглашение."}
          </p>
        </div>
      </div>
    </div>
  );
}

export function SetNewPassword({
  updatePassword,
  onDone,
}: {
  updatePassword: (password: string) => Promise<{ error: string | null }>;
  onDone: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Пароль должен быть не короче 6 символов.");
      return;
    }
    if (password !== confirm) {
      setError("Пароли не совпадают.");
      return;
    }
    setBusy(true);
    try {
      const result = await updatePassword(password);
      if (result.error) {
        setError(result.error);
        return;
      }
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-[440px] rounded-2xl border border-line bg-surface p-6 shadow-pop">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/25 bg-accent-soft text-accent">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-[17px] font-medium text-ink">
              Новый пароль
            </h1>
            <p className="text-[10px] text-faint">
              Ссылка из письма подтверждена
            </p>
          </div>
        </div>
        <p className="mt-4 text-[11.5px] leading-relaxed text-muted">
          Придумайте новый пароль для входа. После сохранения вы останетесь в
          аккаунте.
        </p>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block">
            <span className="label">Новый пароль</span>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Минимум 6 символов"
                className="field pr-9"
                autoComplete="new-password"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                title={showPassword ? "Скрыть пароль" : "Показать пароль"}
                aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint transition hover:text-ink"
              >
                {showPassword ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </label>
          <label className="block">
            <span className="label">Повторите пароль</span>
            <div className="relative">
              <input
                type={showConfirm ? "text" : "password"}
                required
                minLength={6}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                placeholder="Ещё раз"
                className="field pr-9"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((value) => !value)}
                title={showConfirm ? "Скрыть пароль" : "Показать пароль"}
                aria-label={showConfirm ? "Скрыть пароль" : "Показать пароль"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint transition hover:text-ink"
              >
                {showConfirm ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </label>
          {error && (
            <p className="rounded-lg border border-negative/25 bg-negative/10 px-2.5 py-2 text-[11px] text-negative">
              {error}
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            size="md"
            className="w-full"
            disabled={busy}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            Сохранить пароль
          </Button>
        </form>
      </div>
    </div>
  );
}

export function PendingAccess({
  email,
  redeemInvite,
  signOut,
  joinPending = false,
  onCheckAccess,
}: {
  email: string;
  redeemInvite: (code: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  joinPending?: boolean;
  onCheckAccess?: () => void | Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!code.trim()) {
      setError("Введите код приглашения.");
      return;
    }
    setBusy(true);
    try {
      const result = await redeemInvite(code);
      if (result) setError(result);
    } finally {
      setBusy(false);
    }
  };

  const checkAccess = async () => {
    if (!onCheckAccess || checking) return;
    setChecking(true);
    setChecked(false);
    try {
      await onCheckAccess();
      setChecked(true);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-[440px] rounded-2xl border border-line bg-surface p-6 shadow-pop">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/25 bg-accent-soft text-accent">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-[17px] font-medium text-ink">
              Нужен доступ
            </h1>
            <p className="text-[10px] text-faint">{email}</p>
          </div>
        </div>
        <p className="mt-4 text-[11.5px] leading-relaxed text-muted">
          {joinPending
            ? "Аккаунт создан. Заявка уже у владельца полки — как только он одобрит доступ, появится ваш лист и приглашённый список."
            : "Аккаунт создан, но владелец полки ещё не открыл вам доступ. Вставьте код из ссылки-приглашения — после этого появится ваш лист."}
        </p>
        {joinPending && (
          <div className="mt-3 rounded-lg border border-accent/30 bg-accent-soft/40 px-2.5 py-2 text-[10.5px] leading-relaxed text-ink">
            Заявка на совместный список отправлена. Владелец полки увидит её в
            окне «Люди и роли» и одобрит доступ. После одобрения появится ваш
            лист и этот список.
          </div>
        )}
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block">
            <span className="label">Код приглашения</span>
            <input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="Например, a1b2c3d4e5"
              className="field font-mono text-[11px]"
              autoFocus
            />
          </label>
          {error && (
            <p className="rounded-lg border border-negative/25 bg-negative/10 px-2.5 py-2 text-[11px] text-negative">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" size="md" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Активировать доступ
          </Button>
        </form>
        {onCheckAccess && (
          <div className="mt-3">
            <Button
              variant="secondary"
              size="md"
              className="w-full"
              disabled={checking}
              onClick={() => void checkAccess()}
            >
              {checking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Проверить доступ
            </Button>
            {checked && (
              <p className="mt-1.5 text-center text-[10px] leading-relaxed text-faint">
                Пока доступа нет. Если владелец уже одобрил заявку, нажмите
                ещё раз через минуту.
              </p>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-4 w-full text-center text-[10.5px] font-semibold text-faint transition hover:text-negative"
        >
          Выйти из аккаунта
        </button>
      </div>
    </div>
  );
}
