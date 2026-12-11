import { NextResponse } from "next/server";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

// Вход по коду. Supabase Auth умеет входить только по паролю или по ссылке,
// поэтому код живёт в user_metadata, а вход выполняется через служебный ключ:
// находим пользователя по коду и выдаём одноразовый токен magic-link.
//
// Для работы нужен секретный ключ Supabase (service_role). Без него маршрут
// честно отвечает, что вход по коду ещё не настроен.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey =
  process.env.SUPABASE_SECRET_KEY ??
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

function adminClient(): SupabaseClient | null {
  if (!url || !secretKey) return null;
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function normalizeCode(value: unknown) {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
}

function formatCode(code: string) {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

function storedCode(user: User) {
  const raw = user.user_metadata?.login_code;
  return typeof raw === "string" ? normalizeCode(raw) : "";
}

async function findUserByCode(admin: SupabaseClient, code: string) {
  const target = normalizeCode(code);
  if (!target) return null;
  const users = await listUsersCached(admin);
  return users.find((user) => sameCode(storedCode(user), target)) ?? null;
}

async function userFromRequest(admin: SupabaseClient, request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error) return null;
  return data.user ?? null;
}

async function writeCode(admin: SupabaseClient, user: User, code: string) {
  const { error } = await admin.auth.admin.updateUserById(user.id, {
    user_metadata: { ...(user.user_metadata ?? {}), login_code: code },
  });
  if (error) throw new Error(error.message);
  // Список пользователей закэширован — после выдачи нового кода его нужно
  // перечитать, иначе новый код не найдётся в течение TTL.
  invalidateUserCache();
}

// ---------------------------------------------------------------------------
// Ограничение перебора
// ---------------------------------------------------------------------------
// Код из 8 знаков перебрать по сети нереально, но без ограничения маршрут
// всё равно оставался открытым для флуда: каждый попытка сканирует список
// пользователей через служебный ключ.
const ATTEMPT_WINDOW_MS = 5 * 60 * 1000;
const ATTEMPTS_PER_CLIENT = 20;
const ATTEMPTS_TOTAL = 120;

const attemptsByClient = new Map<string, number[]>();
let attemptsAll: number[] = [];

function clientKeyOf(request: Request) {
  const forwarded = request.headers.get("cf-connecting-ip")
    ?? request.headers.get("x-forwarded-for")
    ?? request.headers.get("x-real-ip")
    ?? "unknown";
  return forwarded.split(",")[0].trim() || "unknown";
}

function prune(list: number[], now: number) {
  return list.filter((stamp) => now - stamp < ATTEMPT_WINDOW_MS);
}

// Возвращает секунды до следующей попытки или 0, если можно пробовать.
function retryAfterFor(key: string) {
  const now = Date.now();
  attemptsAll = prune(attemptsAll, now);
  const mine = prune(attemptsByClient.get(key) ?? [], now);
  attemptsByClient.set(key, mine);

  if (mine.length >= ATTEMPTS_PER_CLIENT) {
    return Math.ceil((ATTEMPT_WINDOW_MS - (now - mine[0])) / 1000);
  }
  if (attemptsAll.length >= ATTEMPTS_TOTAL) {
    return Math.ceil((ATTEMPT_WINDOW_MS - (now - attemptsAll[0])) / 1000);
  }
  return 0;
}

function noteAttempt(key: string) {
  const now = Date.now();
  const mine = prune(attemptsByClient.get(key) ?? [], now);
  mine.push(now);
  attemptsByClient.set(key, mine);
  attemptsAll.push(now);
  // Не даём карте расти бесконечно.
  if (attemptsByClient.size > 500) {
    for (const [other, list] of attemptsByClient) {
      if (list.length === 0) attemptsByClient.delete(other);
    }
  }
}

// Сравнение кода без раннего выхода: время ответа не зависит от того, в
// каком разряде нашлось отличие.
function sameCode(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// ---------------------------------------------------------------------------
// Кэш списка пользователей
// ---------------------------------------------------------------------------
// Страница с уже открытой полкой часто дёргает маршрут (например, при
// перегенерации кода), а каждый разворот списка пользователей — дорогой
// запрос к Auth. Кэш живёт в памяти изолята и перечитывается после записи.
const USER_CACHE_TTL_MS = 20 * 1000;

let userCache: { at: number; users: User[] } | null = null;

function invalidateUserCache() {
  userCache = null;
}

async function listUsersCached(admin: SupabaseClient) {
  if (userCache && Date.now() - userCache.at < USER_CACHE_TTL_MS) {
    return userCache.users;
  }
  const users: User[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error) throw new Error(error.message);
    const batch = data?.users ?? [];
    users.push(...batch);
    if (batch.length < 1000) break;
  }
  userCache = { at: Date.now(), users };
  return users;
}

export async function POST(request: Request) {
  const admin = adminClient();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          "Вход по коду не настроен: добавьте секретный ключ Supabase в переменную SUPABASE_SECRET_KEY и перезапустите сайт.",
      },
      { status: 503 },
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const action = String(body.action ?? "");

  try {
    if (action === "signin") {
      const clientKey = clientKeyOf(request);
      const retryAfter = retryAfterFor(clientKey);
      if (retryAfter > 0) {
        return NextResponse.json(
          {
            error:
              "Слишком много попыток входа. Подождите пару минут или войдите по ссылке из письма.",
          },
          {
            status: 429,
            headers: { "retry-after": String(retryAfter) },
          },
        );
      }
      noteAttempt(clientKey);

      const code = normalizeCode(body.code);
      if (code.length !== CODE_LENGTH) {
        return NextResponse.json(
          { error: "Код состоит из 8 символов — проверьте ввод." },
          { status: 400 },
        );
      }
      const user = await findUserByCode(admin, code);
      // Ответ одинаковый и для неизвестного кода, и для сбоя: иначе по
      // разнице в ответах можно понять, какие коды существуют.
      if (!user?.email) {
        return NextResponse.json(
          {
            error:
              "Код не подошёл. Проверьте раскладку или войдите по ссылке из письма.",
          },
          { status: 401 },
        );
      }
      const { data, error } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: user.email,
      });
      if (error) {
        return NextResponse.json(
          {
            error:
              "Код не подошёл. Проверьте раскладку или войдите по ссылке из письма.",
          },
          { status: 401 },
        );
      }
      const tokenHash = data?.properties?.hashed_token;
      if (!tokenHash) {
        return NextResponse.json(
          { error: "Не удалось создать сессию. Попробуйте ещё раз." },
          { status: 500 },
        );
      }
      return NextResponse.json({ tokenHash, email: user.email });
    }

    const user = await userFromRequest(admin, request);
    if (!user) {
      return NextResponse.json(
        { error: "Сначала войдите в аккаунт" },
        { status: 401 },
      );
    }

    if (action === "get") {
      const code = storedCode(user);
      return NextResponse.json({ code: code ? formatCode(code) : null });
    }

    if (action === "regenerate") {
      const code = makeCode();
      await writeCode(admin, user, code);
      return NextResponse.json({ code: formatCode(code) });
    }

    return NextResponse.json({ error: "Неизвестное действие" }, { status: 400 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось выполнить запрос";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
