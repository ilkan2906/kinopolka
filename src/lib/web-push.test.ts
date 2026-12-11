import { describe, expect, it } from "vitest";
import {
  base64UrlToBytes,
  buildVapidAuth,
  bytesToBase64Url,
  encryptPushPayload,
  type PushSubscriptionRecord,
  type VapidKeys,
} from "./web-push";

const encoder = new TextEncoder();

function concat(...parts: Uint8Array<ArrayBuffer>[]): Uint8Array<ArrayBuffer> {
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
  salt: Uint8Array<ArrayBuffer>,
  ikm: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  length: number,
) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

// Получатель: ровно то, что делает браузер при push-событии.
async function browserDecrypt(body: Uint8Array<ArrayBuffer>, privateKey: CryptoKey) {
  const salt = body.slice(0, 16);
  const idLength = body[20];
  const asPublic = body.slice(21, 21 + idLength);
  const ciphertext = body.slice(21 + idLength);

  const asKey = await crypto.subtle.importKey(
    "raw",
    asPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, privateKey, 256),
  );
  const uaPublic = new Uint8Array(
    await crypto.subtle.exportKey("raw", (await uaKeyPair).publicKey),
  );
  const ikm = await hkdf(
    authSecret,
    shared,
    concat(encoder.encode("WebPush: info\0"), uaPublic, asPublic),
    32,
  );
  const cek = await hkdf(salt, ikm, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, encoder.encode("Content-Encoding: nonce\0"), 12);
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, aesKey, ciphertext),
  );
  // Последний байт 0x02 — признак конца записи.
  return new TextDecoder().decode(plain.slice(0, plain.length - 1));
}

let uaKeyPair: Promise<CryptoKeyPair>;
let authSecret: Uint8Array<ArrayBuffer>;
let subscription: PushSubscriptionRecord;

async function prepare() {
  uaKeyPair = crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ]) as Promise<CryptoKeyPair>;
  const pair = await uaKeyPair;
  const publicBytes = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  authSecret = crypto.getRandomValues(new Uint8Array(16));
  subscription = {
    endpoint: "https://push.example.com/abc",
    p256dh: bytesToBase64Url(publicBytes),
    auth: bytesToBase64Url(authSecret),
  };
}

const vapidSubject = "mailto:test@example.com";

// Ключи генерируются в тесте: настоящие VAPID-секреты в коде не хранятся.
async function makeVapid(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign"],
  )) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return {
    publicKey: bytesToBase64Url(raw),
    privateKey: jwk.d ?? "",
    subject: vapidSubject,
  };
}


describe("Web Push", () => {
  it("пакет расшифровывается так же, как в браузере", async () => {
    await prepare();
    const message = JSON.stringify({ title: "Совет", body: "Матрица" });
    const body = await encryptPushPayload(subscription, message);
    const pair = await uaKeyPair;
    const decrypted = await browserDecrypt(body, pair.privateKey as CryptoKey);
    expect(decrypted).toBe(message);
  });

  it("каждый пакет шифруется своим ключом", async () => {
    await prepare();
    const first = await encryptPushPayload(subscription, "a");
    const second = await encryptPushPayload(subscription, "a");
    expect(bytesToBase64Url(first)).not.toBe(bytesToBase64Url(second));
  });

  it("VAPID-подпись проверяется публичным ключом", async () => {
    const vapid = await makeVapid();
    const authorization = await buildVapidAuth(subscription.endpoint, vapid);
    expect(authorization.startsWith("vapid t=")).toBe(true);
    const jwt = authorization.slice("vapid t=".length).split(", k=")[0];
    const [header, claims, signature] = jwt.split(".");

    expect(JSON.parse(new TextDecoder().decode(base64UrlToBytes(header)))).toEqual({
      typ: "JWT",
      alg: "ES256",
    });
    const data = JSON.parse(new TextDecoder().decode(base64UrlToBytes(claims)));
    expect(data.aud).toBe("https://push.example.com");
    expect(data.sub).toBe("mailto:test@example.com");
    expect(data.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));

    const publicBytes = base64UrlToBytes(vapid.publicKey);
    const key = await crypto.subtle.importKey(
      "jwk",
      {
        kty: "EC",
        crv: "P-256",
        x: bytesToBase64Url(publicBytes.slice(1, 33)),
        y: bytesToBase64Url(publicBytes.slice(33, 65)),
      },
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      base64UrlToBytes(signature),
      encoder.encode(`${header}.${claims}`),
    );
    expect(valid).toBe(true);
  });
});
