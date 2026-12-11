"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, Loader2 } from "lucide-react";
import {
  disablePush,
  enablePush,
  pushEnabled,
  pushPermission,
  pushSupported,
} from "@/lib/push-client";
import { Button } from "./ui";

type PushState = "loading" | "unsupported" | "off" | "on" | "denied";

// Переключатель уведомлений. Живёт рядом с советами: именно там проще всего
// понять, зачем они нужны.
export function PushBell({ userId }: { userId: string }) {
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!pushSupported()) {
        if (!cancelled) setState("unsupported");
        return;
      }
      const [enabled, permission] = await Promise.all([
        pushEnabled(),
        pushPermission(),
      ]);
      if (cancelled) return;
      setState(enabled ? "on" : permission === "denied" ? "denied" : "off");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = async () => {
    setBusy(true);
    setError("");
    try {
      if (state === "on") {
        const result = await disablePush();
        if (result.error) setError(result.error);
        else setState("off");
      } else {
        const result = await enablePush(userId);
        if (result.error) {
          setError(result.error);
          setState((await pushPermission()) === "denied" ? "denied" : "off");
        } else {
          setState("on");
        }
      }
    } finally {
      setBusy(false);
    }
  };

  if (state === "loading") return null;

  if (state === "unsupported") {
    return (
      <p className="text-[10px] leading-relaxed text-faint">
        Этот браузер не поддерживает уведомления. На iPhone добавьте сайт на
        экран «Домой» — тогда поддерживает.
      </p>
    );
  }

  if (state === "denied") {
    return (
      <p className="text-[10px] leading-relaxed text-faint">
        Уведомления запрещены в настройках браузера. Разрешите их для этого
        сайта и обновите страницу.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-2/50 px-2.5 py-2">
      {state === "on" ? (
        <BellRing className="h-3.5 w-3.5 shrink-0 text-positive" />
      ) : (
        <Bell className="h-3.5 w-3.5 shrink-0 text-faint" />
      )}
      <span className="min-w-0 flex-1 text-[10.5px] leading-relaxed text-muted">
        {state === "on"
          ? "Уведомления включены: советы придут на телефон, даже когда сайт закрыт."
          : "Включите уведомления, чтобы узнавать о советах друзей, не открывая сайт."}
      </span>
      <Button
        variant={state === "on" ? "ghost" : "outline"}
        size="sm"
        disabled={busy}
        onClick={() => void toggle()}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : state === "on" ? (
          <BellOff className="h-3.5 w-3.5" />
        ) : (
          <Bell className="h-3.5 w-3.5" />
        )}
        {state === "on" ? "Выключить" : "Включить"}
      </Button>
      {error && (
        <p className="w-full text-[9.5px] leading-relaxed text-negative">
          {error}
        </p>
      )}
    </div>
  );
}
