// Отправка Web Push без сторонних библиотек.
//
// `web-push` не годится: он ходит в сеть через node:https, а в Cloudflare
// Workers есть только fetch. Поэтому шифрование (RFC 8291, aes128gcm) и
// VAPID-подпись (RFC 8292, ES256) сделаны на WebCrypto — он одинаково
// работает и в браузере, и в Node, и в Workers.
//
// Тест `web-push.test.ts` расшифровывает собранный пакет так же, как это
// делает браузер, и проверяет подпись VAPID.

export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface VapidKeys {
  publicKey: string;
  /** Приватный ключ в base64url (сырой d из JWK). */
  privateKey: string;
  /** mailto: или https:-адрес владельца ключей. */
  subject: string;
}

const encoder = new TextEncoder();

export type Bytes = Uint8Array<ArrayBuffer>;

export function base64UrlToBytes(value: string): Bytes {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  const binary = atob(padded + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64Url(bytes: Bytes): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concatBytes(...parts: Bytes[]): Bytes {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

async function hkdf(
  salt: Bytes,
  ikm: Bytes,
  info: Bytes,
  length: number,
): Promise<Bytes> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt,
      info,
    },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

async function importP256(publicKeyBytes: Bytes, privateKey?: Bytes) {
  return crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: bytesToBase64Url(publicKeyBytes.slice(1, 33)),
      y: bytesToBase64Url(publicKeyBytes.slice(33, 65)),
      ...(privateKey ? { d: bytesToBase64Url(privateKey) } : {}),
    },
    { name: "ECDH", namedCurve: "P-256" },
    false,
    privateKey ? ["deriveBits"] : [],
  );
}

async function importVapidPrivate(keys: VapidKeys) {
  const publicBytes = base64UrlToBytes(keys.publicKey);
  return crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: bytesToBase64Url(publicBytes.slice(1, 33)),
      y: bytesToBase64Url(publicBytes.slice(33, 65)),
      d: keys.privateKey,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
}

// RFC 8291: сборка зашифрованного тела запроса.
export async function encryptPushPayload(
  subscription: PushSubscriptionRecord,
  payload: string,
): Promise<Bytes> {
  const userAgentPublic = base64UrlToBytes(subscription.p256dh);
  const authSecret = base64UrlToBytes(subscription.auth);

  const asKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const asPublicRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", asKeys.publicKey),
  );

  const userAgentKey = await importP256(userAgentPublic);
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: userAgentKey },
      asKeys.privateKey,
      256,
    ),
  );

  const keyInfo = concatBytes(
    encoder.encode("WebPush: info\0"),
    userAgentPublic,
    asPublicRaw,
  );
  const ikm = await hkdf(authSecret, sharedSecret, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(
    salt,
    ikm,
    encoder.encode("Content-Encoding: aes128gcm\0"),
    16,
  );
  const nonce = await hkdf(
    salt,
    ikm,
    encoder.encode("Content-Encoding: nonce\0"),
    12,
  );

  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, [
    "encrypt",
  ]);
  // 0x02 — конец сообщения (delimiter), без него браузер не примет пакет.
  const plaintext = concatBytes(encoder.encode(payload), new Uint8Array([2]));
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      aesKey,
      plaintext,
    ),
  );

  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096);
  const keyIdLength = new Uint8Array([asPublicRaw.length]);

  return concatBytes(
    salt,
    recordSize,
    keyIdLength,
    asPublicRaw,
    encrypted,
  );
}

// RFC 8292: JWT для заголовка Authorization.
export async function buildVapidAuth(
  endpoint: string,
  keys: VapidKeys,
): Promise<string> {
  const audience = new URL(endpoint).origin;
  const header = bytesToBase64Url(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToBase64Url(
    encoder.encode(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: keys.subject,
      }),
    ),
  );
  const signingInput = `${header}.${claims}`;
  const key = await importVapidPrivate(keys);
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      encoder.encode(signingInput),
    ),
  );
  const jwt = `${signingInput}.${bytesToBase64Url(signature)}`;
  return `vapid t=${jwt}, k=${keys.publicKey}`;
}

export interface PushResult {
  endpoint: string;
  ok: boolean;
  status: number;
  /** 404/410 — подписка устарела, её нужно удалить из базы. */
  expired: boolean;
}

export async function sendWebPush(
  subscription: PushSubscriptionRecord,
  payload: string,
  keys: VapidKeys,
): Promise<PushResult> {
  try {
    const [body, authorization] = await Promise.all([
      encryptPushPayload(subscription, payload),
      buildVapidAuth(subscription.endpoint, keys),
    ]);
    const response = await fetch(subscription.endpoint, {
      method: "POST",
      headers: {
        Authorization: authorization,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "86400",
        Urgency: "normal",
      },
      body,
    });
    return {
      endpoint: subscription.endpoint,
      ok: response.ok,
      status: response.status,
      expired: response.status === 404 || response.status === 410,
    };
  } catch {
    return { endpoint: subscription.endpoint, ok: false, status: 0, expired: false };
  }
}
