"use client";

import { supabase } from "./supabase";
import { bytesToBase64Url } from "./web-push";

// Клиентская часть push-уведомлений: подписка устройства и просьба
// «уведомить получателей». Сам текст собирает сервер.

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export function pushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    Boolean(PUBLIC_KEY)
  );
}

export async function pushPermission() {
  if (!pushSupported()) return "unsupported" as const;
  return Notification.permission;
}

async function swReady(
  timeout = 4000,
): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  // В dev service worker не регистрируется — не ждём вечно.
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), timeout)),
  ]);
}

function keyBytes() {
  const binary = atob(PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function subscriptionKeys(subscription: PushSubscription) {
  const json = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    p256dh: json.keys?.p256dh ?? "",
    auth: json.keys?.auth ?? "",
  };
}

// Сохраняем подписку в базу: одна строка на устройство.
async function saveSubscription(userId: string, subscription: PushSubscription) {
  if (!supabase) return { error: "Supabase не настроен" };
  const keys = subscriptionKeys(subscription);
  if (!keys.p256dh || !keys.auth) {
    return { error: "Браузер вернул неполную подписку" };
  }
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: keys.endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      user_agent: navigator.userAgent.slice(0, 300),
    },
    { onConflict: "endpoint" },
  );
  return { error: error?.message ?? null };
}

export async function enablePush(userId: string) {
  if (!pushSupported()) {
    return { error: "Этот браузер не поддерживает уведомления" };
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { error: "Разрешение на уведомления не выдано" };
  }
  const registration = await swReady();
  if (!registration) {
    return { error: "Сайт ещё не готов принимать уведомления — обновите страницу" };
  }
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(),
    }));
  return saveSubscription(userId, subscription);
}

export async function disablePush() {
  if (!pushSupported()) return { error: null };
  const registration = await swReady();
  if (!registration) return { error: null };
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return { error: null };
  if (supabase) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", subscription.endpoint);
  }
  await subscription.unsubscribe();
  return { error: null };
}

export async function pushEnabled() {
  if (!pushSupported()) return false;
  const registration = await swReady();
  if (!registration) return false;
  const subscription = await registration.pushManager.getSubscription();
  return Boolean(subscription);
}

// Просим сервер отправить уведомление. Ошибки не показываем: пуш — не
// критичная часть, совет уже сохранён.
export async function requestPush(
  kind: "recommendation" | "owner",
  reason?: "signup" | "join",
) {
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch("/api/push", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ kind, reason }),
    });
  } catch {
    // Молча: уведомление не должно мешать основному действию.
  }
}

export function publicKeyPreview() {
  return bytesToBase64Url(keyBytes()).slice(0, 12);
}
