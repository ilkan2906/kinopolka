"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useCloudStore } from "@/lib/cloud-store";
import { supabaseEnabled } from "@/lib/supabase";
import { useDemoStore } from "@/lib/store";
import { AppShell } from "./app-shell";
import { AppSkeleton } from "./app-skeleton";
import { AuthScreen, PendingAccess, SetNewPassword } from "./auth-screen";
import { Button } from "./ui";

const emptySubscribe = () => () => {};

export function ClientApp() {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  if (!mounted) return <AppSkeleton />;
  return supabaseEnabled ? <CloudApp /> : <DemoApp />;
}

function DemoApp() {
  const store = useDemoStore();
  return <AppShell store={store} />;
}

function CloudApp() {
  const store = useCloudStore();
  const joinAttempted = useRef<string | null>(null);
  const [joinPending, setJoinPending] = useState(false);

  // Человек пришёл по ссылке на список и зарегистрировался: отправляем заявку.
  // Новому пользователю доступ выдаст владелец полки, уже одобренный вступает
  // сразу. Для вошедших пользователей то же самое делает AppShell.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const token = new URLSearchParams(window.location.search)
      .get("list")
      ?.trim();
    if (!token || !store.session) return;
    const attemptKey = `${store.session.user.id}:${token}`;
    if (joinAttempted.current === attemptKey) return;
    if (store.profile && store.profile.role !== "none") return;
    joinAttempted.current = attemptKey;
    void store.joinListByToken(token).then((result) => {
      if (result.pending) setJoinPending(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- повторный вход по токену не нужен
  }, [store.session, store.profile, store.joinListByToken]);

  if (!store.authReady) return <AppSkeleton />;

  if (store.recoveryMode) {
    return (
      <SetNewPassword
        updatePassword={store.updatePassword}
        onDone={() => undefined}
      />
    );
  }

  // Не размонтируем полку, если профиль уже загружен: обновление токена
  // Supabase не должно закрывать открытые окна (импорт Excel и т.п.).
  if (!store.profileReady && !store.profile) return <AppSkeleton />;

  if (!store.session) {
    return (
      <AuthScreen
        signIn={store.signIn}
        signInWithCode={store.signInWithCode}
        signUp={store.signUp}
        verifySignup={store.verifySignup}
        resendConfirmation={store.resendConfirmation}
        requestPasswordReset={store.requestPasswordReset}
        sendLoginLink={store.sendLoginLink}
      />
    );
  }

  if (!store.profile && store.profileError) {
    return (
      <SetupError
        error={store.profileError}
        retry={() => window.location.reload()}
      />
    );
  }

  if (!store.profile || store.profile.role === "none") {
    return (
      <PendingAccess
        email={store.session.user.email ?? ""}
        redeemInvite={store.redeemInvite}
        signOut={store.signOut}
        joinPending={joinPending}
        onCheckAccess={store.refreshProfile}
      />
    );
  }

  if (!store.hydrated && store.users.length === 0) return <AppSkeleton />;

  if (store.dataError && store.users.length === 0) {
    return (
      <SetupError
        error={store.dataError}
        retry={() => window.location.reload()}
      />
    );
  }

  return <AppShell store={store} />;
}

function SetupError({
  error,
  retry,
}: {
  error: string;
  retry: () => void;
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-[520px] rounded-2xl border border-line bg-surface p-6 shadow-pop">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-negative/25 bg-negative/10 text-negative">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-[17px] font-medium text-ink">
              База ещё не готова
            </h1>
            <p className="text-[10px] text-faint">Supabase вернул ошибку</p>
          </div>
        </div>
        <p className="mt-4 text-[11.5px] leading-relaxed text-muted">
          Остался один шаг: включить базу данных. Это делается один раз и
          бесплатно.
        </p>
        <ol className="mt-3 space-y-2 text-[11.5px] leading-relaxed text-muted">
          <li>
            <span className="font-semibold text-ink">1.</span> Откройте проект
            Supabase → раздел <span className="font-semibold text-ink">SQL Editor</span>.
          </li>
          <li>
            <span className="font-semibold text-ink">2.</span> Скопируйте весь
            текст файла <code>supabase/schema.sql</code> из папки сайта и
            вставьте в редактор.
          </li>
          <li>
            <span className="font-semibold text-ink">3.</span> Нажмите{" "}
            <span className="font-semibold text-ink">Run</span>, дождитесь
            «Success», затем нажмите кнопку ниже.
          </li>
        </ol>
        <p className="mt-3 text-[10px] leading-relaxed text-faint">
          После этого первый зарегистрированный аккаунт автоматически станет
          владельцем, а друзьям можно будет выдавать ссылки-приглашения.
        </p>
        <pre className="mt-3 max-h-[160px] overflow-auto rounded-lg border border-line bg-surface-2 p-2.5 text-[10px] leading-relaxed text-negative">
          {error}
        </pre>
        <Button variant="primary" size="md" className="mt-4 w-full" onClick={retry}>
          <RefreshCw className="h-4 w-4" />
          Проверить снова
        </Button>
      </div>
    </div>
  );
}
