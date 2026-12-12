import { createHash, randomBytes } from "node:crypto";
import {
  OAUTH_SCOPES,
  TARGET_USER_ID,
  TARGET_USERNAME,
  getClientId,
  getClientSecret,
  resolveBaseUrl,
} from "./config.js";
import {
  deleteOAuthState,
  deleteSession,
  loadOAuthState,
  loadSession,
  saveOAuthState,
  saveSession,
} from "./file-store.js";

function base64Url(buffer) {
  return Buffer.from(buffer)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function createPkcePair() {
  const verifier = base64Url(randomBytes(32));
  const challenge = base64Url(createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

export function createState() {
  return base64Url(randomBytes(24));
}

export async function beginOAuth(request, viewerSub) {
  const clientId = await getClientId();
  if (!clientId) {
    throw new Error("X_CLIENT_ID is not configured");
  }

  const { verifier, challenge } = createPkcePair();
  const state = createState();
  const redirectUri = `${await resolveBaseUrl(request)}/api/auth/callback`;

  await saveOAuthState(state, {
    state,
    viewer_sub: viewerSub,
    code_verifier: verifier,
    redirect_uri: redirectUri,
    created_at: new Date().toISOString(),
  });

  const url = new URL("https://x.com/i/oauth2/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", OAUTH_SCOPES);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");

  return { authorizeUrl: url.toString(), redirectUri };
}

async function tokenRequest(body) {
  const clientId = await getClientId();
  const clientSecret = await getClientSecret();
  const headers = { "Content-Type": "application/x-www-form-urlencoded" };

  if (clientSecret) {
    headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
  } else {
    body.set("client_id", clientId);
  }

  const res = await fetch("https://api.x.com/2/oauth2/token", {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.timeout(30_000),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.error_description || data.error || res.statusText;
    throw new Error(`OAuth token exchange failed: ${detail}`);
  }
  return data;
}

export async function exchangeCode(request, { code, state, expectedViewerSub }) {
  const row = await loadOAuthState(state);
  if (!row) throw new Error("Invalid or expired OAuth state");

  if (!expectedViewerSub || row.viewer_sub !== expectedViewerSub) {
    await deleteOAuthState(state);
    throw new Error("oauth_identity_mismatch");
  }

  await deleteOAuthState(state);

  const redirectUri =
    row.redirect_uri || `${await resolveBaseUrl(request)}/api/auth/callback`;
  const body = new URLSearchParams({
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
    code_verifier: row.code_verifier,
  });

  const token = await tokenRequest(body);
  const me = await fetch("https://api.x.com/2/users/me?user.fields=username,name", {
    headers: { Authorization: `Bearer ${token.access_token}` },
    signal: AbortSignal.timeout(30_000),
  }).then(async (r) => {
    const j = await r.json();
    if (!r.ok) throw new Error(j?.detail || j?.title || "Failed to load /2/users/me");
    return j.data;
  });

  const expiresAt = token.expires_in
    ? new Date(Date.now() + Number(token.expires_in) * 1000).toISOString()
    : null;

  const usernameOk =
    String(me.username || "").toLowerCase() === TARGET_USERNAME.toLowerCase();
  const idOk = String(me.id || "") === TARGET_USER_ID;
  if (!usernameOk || !idOk) {
    throw new Error("connected_wrong_account");
  }

  await saveSession(expectedViewerSub, {
    viewer_sub: expectedViewerSub,
    x_user_id: me.id,
    x_username: me.username,
    x_name: me.name || "",
    access_token: token.access_token,
    refresh_token: token.refresh_token || null,
    token_expires_at: expiresAt,
    scopes: token.scope || OAUTH_SCOPES,
    updated_at: new Date().toISOString(),
  });

  return {
    viewerSub: expectedViewerSub,
    user: me,
    redirectUri,
  };
}

export async function getSession(viewerSub) {
  return loadSession(viewerSub);
}

export async function clearSession(viewerSub) {
  await deleteSession(viewerSub);
}

export async function getValidAccessToken(viewerSub) {
  const session = await getSession(viewerSub);
  if (!session) return null;

  const expiresAt = session.token_expires_at
    ? new Date(session.token_expires_at).getTime()
    : 0;
  const stillValid = !expiresAt || expiresAt - Date.now() > 60_000;
  if (stillValid) return session;

  if (!session.refresh_token) return session;

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: session.refresh_token,
  });
  const token = await tokenRequest(body);
  const newExpires = token.expires_in
    ? new Date(Date.now() + Number(token.expires_in) * 1000).toISOString()
    : null;

  const next = {
    ...session,
    access_token: token.access_token,
    refresh_token: token.refresh_token || session.refresh_token,
    token_expires_at: newExpires,
    scopes: token.scope || session.scopes,
    updated_at: new Date().toISOString(),
  };
  await saveSession(viewerSub, next);
  return next;
}
