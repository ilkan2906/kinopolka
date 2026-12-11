/* КиноПолка — офлайн-оболочка.
 *
 * Задача: если интернет пропал, сайт всё равно открывается, показывает
 * последнюю загруженную страницу и даёт добавлять тайтлы (они уйдут в
 * очередь и отправятся в облако, когда сеть вернётся).
 *
 * Стратегии:
 *  - переходы по страницам (HTML) — сначала сеть, при ошибке — копия из кэша;
 *  - статика Next.js (/_next/static), шрифты, картинки — сначала кэш;
 *  - /api/* не кэшируем: TMDb и постеры должны быть живыми.
 */

const CACHE = "kinopolka-shell-v4";
const APP_SHELL = "/";
const PRECACHE = [
  APP_SHELL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            await cache.add(new Request(url, { cache: "reload" }));
          } catch {
            // Первый запуск мог случиться без сети — не критично.
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const hadOldShell = keys.some(
        (key) => key.startsWith("kinopolka-shell-") && key !== CACHE,
      );
      await Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
      // Один раз после крупного обновления перезагружаем открытые вкладки:
      // иначе страница продолжает работать на старом JavaScript из кэша.
      // Без этого после смены сборки можно долго видеть устаревший экран.
      if (hadOldShell) {
        const windows = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        await Promise.all(
          windows.map(async (client) => {
            try {
              if ("navigate" in client) await client.navigate(client.url);
            } catch {
              // Вкладку могли закрыть — это не ошибка.
            }
          }),
        );
      }
    })(),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const cached =
    (await cache.match(APP_SHELL)) || (await cache.match(request));
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) {
      cache.put(APP_SHELL, fresh.clone());
      return fresh;
    }
    // 502/503/504 обычно значат «сервер недоступен», а не «страницы нет».
    if (cached && fresh.status >= 500) return cached;
    return fresh;
  } catch {
    if (cached) return cached;
    return new Response(
      "<!doctype html><meta charset=\"utf-8\"><title>Нет сети</title><body style=\"font-family:system-ui;padding:40px;color:#ddd;background:#14161c\"><h1>Нет интернета</h1><p>Откройте КиноПолку один раз с подключением — после этого она будет открываться и без сети.</p></body>",
      { headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const fresh = await fetch(request);
  if (fresh && fresh.ok) {
    cache.put(request, fresh.clone());
  }
  return fresh;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
    return;
  }

  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icon") ||
    /\.(?:css|js|woff2?|png|jpe?g|svg|webp|avif|ico)$/.test(url.pathname)
  ) {
    event.respondWith(cacheFirst(request));
  }
});

// --- Push-уведомления ------------------------------------------------------
// Текст приходит зашифрованным от сервера; здесь только показываем его и
// открываем нужный экран по клику.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = data.title || "КиноПолка";
  const options = {
    body: data.body || "Есть новое событие",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: data.tag || "kinopolka",
    data: { url: data.url || "/" },
    vibrate: [80, 40, 80],
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) {
            try {
              await client.navigate(target);
            } catch {
              // Навигация не критична: окно уже открыто.
            }
          }
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(target);
    })(),
  );
});