import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { sql } from "./db.js";

const SECRET_ROW = "x_oauth";
const SETTINGS_ROW = "runtime";
const SCRYPT_SALT = "x-cleaner-oauth-v1";

let memoryCache = null;

function deriveKey() {
  const password =
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.CREDENTIALS_ENC_KEY?.trim() ||
    "";
  if (!password) {
    throw new Error("ADMIN_PASSWORD (or CREDENTIALS_ENC_KEY) required to encrypt credentials");
  }
  return scryptSync(password, SCRYPT_SALT, 32);
}

function encryptJson(payload) {
  const key = deriveKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
  };
}

function decryptJson({ ciphertext, iv, tag }) {
  const key = deriveKey();
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64")),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString("utf8"));
}

export function clearCredentialCache() {
  memoryCache = null;
}

export async function saveOAuthCredentials({
  clientId,
  clientSecret = "",
  baseUrl = "",
}) {
  const id = String(clientId || "").trim();
  if (!id) throw new Error("client_id_required");
  if (id.length > 200) throw new Error("client_id_too_long");

  const secret = String(clientSecret || "").trim();
  if (secret.length > 400) throw new Error("client_secret_too_long");

  const payload = {
    clientId: id,
    clientSecret: secret,
    savedAt: new Date().toISOString(),
  };
  const sealed = encryptJson(payload);
  const meta = {
    clientIdHint: id.length <= 8 ? "••••" : `${id.slice(0, 4)}…${id.slice(-4)}`,
    hasClientSecret: Boolean(secret),
  };

  await sql(
    `insert into app_secrets (id, ciphertext, iv, tag, meta, updated_at)
     values ($1, $2, $3, $4, $5::jsonb, now())
     on conflict (id) do update set
       ciphertext = excluded.ciphertext,
       iv = excluded.iv,
       tag = excluded.tag,
       meta = excluded.meta,
       updated_at = now()`,
    [SECRET_ROW, sealed.ciphertext, sealed.iv, sealed.tag, JSON.stringify(meta)],
  );

  if (baseUrl) {
    await mergeSettings({ appBaseUrl: String(baseUrl).replace(/\/$/, "") });
  }

  memoryCache = payload;
  return getCredentialStatus();
}

export async function loadOAuthCredentials() {
  if (memoryCache?.clientId) return memoryCache;

  const envId = process.env.X_CLIENT_ID?.trim() || "";
  const envSecret = process.env.X_CLIENT_SECRET?.trim() || "";
  if (envId) {
    memoryCache = { clientId: envId, clientSecret: envSecret, fromEnv: true };
    return memoryCache;
  }

  const rows = await sql(
    "select ciphertext, iv, tag from app_secrets where id = $1",
    [SECRET_ROW],
  );
  if (!rows[0]) return null;

  try {
    const payload = decryptJson(rows[0]);
    if (!payload?.clientId) return null;
    memoryCache = {
      clientId: payload.clientId,
      clientSecret: payload.clientSecret || "",
      fromEnv: false,
    };
    return memoryCache;
  } catch {
    // Wrong ADMIN_PASSWORD / corrupt blob — treat as missing, never leak.
    return null;
  }
}

export async function getCredentialStatus() {
  const envId = process.env.X_CLIENT_ID?.trim() || "";
  if (envId) {
    return {
      configured: true,
      source: "env",
      clientIdHint:
        envId.length <= 8 ? "••••" : `${envId.slice(0, 4)}…${envId.slice(-4)}`,
      hasClientSecret: Boolean(process.env.X_CLIENT_SECRET?.trim()),
    };
  }

  const rows = await sql(
    "select meta, updated_at from app_secrets where id = $1",
    [SECRET_ROW],
  );
  if (!rows[0]) {
    return {
      configured: false,
      source: null,
      clientIdHint: null,
      hasClientSecret: false,
    };
  }

  const meta = rows[0].meta || {};
  return {
    configured: true,
    source: "encrypted_store",
    clientIdHint: meta.clientIdHint || "••••",
    hasClientSecret: Boolean(meta.hasClientSecret),
    updatedAt: rows[0].updated_at,
  };
}

export async function clearOAuthCredentials() {
  await sql("delete from app_secrets where id = $1", [SECRET_ROW]);
  memoryCache = null;
}

export async function getSettings() {
  const rows = await sql("select value from app_settings where id = $1", [
    SETTINGS_ROW,
  ]);
  return rows[0]?.value || {};
}

export async function mergeSettings(patch) {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await sql(
    `insert into app_settings (id, value, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (id) do update set
       value = excluded.value,
       updated_at = now()`,
    [SETTINGS_ROW, JSON.stringify(next)],
  );
  return next;
}
