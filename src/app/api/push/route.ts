import { NextResponse } from "next/server";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { sendWebPush, type PushSubscriptionRecord, type VapidKeys } from "@/lib/web-push";

// Отправка push-уведомлений. Клиент только просит «уведоми получателей», а
// текст собирается здесь из базы: иначе любой мог бы прислать что угодно
// от имени сайта. Служебный ключ живёт только на сервере.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey =
  process.env.SUPABASE_SECRET_KEY ??
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "";

const vapid: VapidKeys | null =
  process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
    ? {
        publicKey: process.env.VAPID_PUBLIC_KEY,
        privateKey: process.env.VAPID_PRIVATE_KEY,
        subject: process.env.VAPID_SUBJECT || "mailto:kinopolka@example.com",
      }
    : null;

function adminClient(): SupabaseClient | null {
  if (!url || !secretKey) return null;
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function callerFrom(request: Request, admin: SupabaseClient): Promise<User | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error) return null;
  return data.user ?? null;
}

interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

async function sendToUsers(
  admin: SupabaseClient,
  userIds: string[],
  message: PushMessage,
) {
  if (!vapid || userIds.length === 0) return { sent: 0, failed: 0 };

  const { data } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", userIds);
  const subscriptions = (data ?? []) as (PushSubscriptionRecord & { id: string })[];
  if (subscriptions.length === 0) return { sent: 0, failed: 0 };

  const payload = JSON.stringify(message);
  const results = await Promise.all(
    subscriptions.map((subscription) => sendWebPush(subscription, payload, vapid)),
  );

  // Просроченные подписки (404/410) удаляем, чтобы не тратить запросы.
  const stale = results
    .filter((result) => result.expired)
    .map((result) => result.endpoint);
  if (stale.length > 0) {
    await admin.from("push_subscriptions").delete().in("endpoint", stale);
  }
  return {
    sent: results.filter((result) => result.ok).length,
    failed: results.filter((result) => !result.ok).length,
  };
}

function snippet(value: string | null | undefined) {
  const text = (value ?? "").trim().replace(/\s+/g, " ");
  return text.length > 90 ? `${text.slice(0, 90)}…` : text;
}

export async function POST(request: Request) {
  if (!vapid) {
    return NextResponse.json({ error: "push_not_configured" }, { status: 503 });
  }
  const admin = adminClient();
  if (!admin) {
    return NextResponse.json({ error: "supabase_not_configured" }, { status: 503 });
  }

  const user = await callerFrom(request, admin);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { kind?: string; reason?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  try {
    const { data: profile } = await admin
      .from("profiles")
      .select("name")
      .eq("id", user.id)
      .maybeSingle();
    const senderName = (profile?.name as string | undefined) ?? "Участник";

    if (body.kind === "recommendation") {
      // Берём советы, отправленные этим человеком за последние минуты: их
      // получатели и должны получить пуш.
      const since = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      const { data: recommendations } = await admin
        .from("recommendations")
        .select("to_user_id, title, comment")
        .eq("from_user_id", user.id)
        .gte("created_at", since);
      const rows = (recommendations ?? []) as {
        to_user_id: string;
        title: string;
        comment: string | null;
      }[];
      const recipients = [...new Set(rows.map((row) => row.to_user_id))];
      const first = rows[0];
      const message: PushMessage = {
        title: first ? `Совет от ${senderName}` : "Новый совет",
        body: first
          ? `${first.title}${first.comment ? ` — ${snippet(first.comment)}` : ""}`
          : "Откройте «Советы друзьям»",
        url: "/?inbox=1",
        tag: "recommendation",
      };
      const result = await sendToUsers(admin, recipients, message);
      return NextResponse.json(result);
    }

    if (body.kind === "owner") {
      // Заявки и новые аккаунты: сообщаем главному владельцу полки.
      const { data: owners } = await admin
        .from("profiles")
        .select("id")
        .eq("role", "owner");
      const ownerIds = ((owners ?? []) as { id: string }[])
        .map((row) => row.id)
        .filter((id) => id !== user.id);
      const message: PushMessage =
        body.reason === "signup"
          ? {
              title: "Новая заявка на доступ",
              body: `${senderName} зарегистрировался и ждёт доступа`,
              url: "/?team=1",
              tag: "owner-signup",
            }
          : {
              title: "Просят доступ к списку",
              body: `${senderName} хочет присоединиться`,
              url: "/?team=1",
              tag: "owner-join",
            };
      const result = await sendToUsers(admin, ownerIds, message);
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "unknown_kind" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "push_failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
