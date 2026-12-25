import { createHmac, timingSafeEqual } from "node:crypto";

const COOKIE = "xc_private_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 7;

function getPassword() {
  return process.env.ADMIN_PASSWORD?.trim() || "";
}

export function passwordGateEnabled() {
  return getPassword() !== "";
}

function sign(payload) {
  const secret = getPassword();
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verify(token) {
  const secret = getPassword();
  if (!secret || !token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload?.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function readSessionCookie(request) {
  const header = request.headers.get("cookie") || "";
  const match = header
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${COOKIE}=`));
  if (!match) return null;
  return verify(decodeURIComponent(match.slice(COOKIE.length + 1)));
}

export function checkPassword(password) {
  const expected = getPassword();
  if (!expected || typeof password !== "string") return false;
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function sessionCookieValue() {
  return sign({
    sub: "owner:selfhost",
    name: "Owner",
    exp: Date.now() + MAX_AGE_SEC * 1000,
  });
}

export function sessionSetCookieHeader(token) {
  const secure =
    process.env.NODE_ENV === "production" ||
    Boolean(process.env.APP_BASE_URL?.startsWith("https://"));
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_SEC}${
    secure ? "; Secure" : ""
  }`;
}

export function sessionClearCookieHeader() {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function selfHostIdentity(session) {
  return {
    verified: true,
    kind: "person",
    sub: session.sub || "owner:selfhost",
    name: session.name || "Owner",
    email: "",
    emailVerified: false,
    simulated: false,
    userId: 0,
    token: "",
  };
}
