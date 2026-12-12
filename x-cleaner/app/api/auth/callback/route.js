import { getIdentity } from "../../../../cursor/identity.js";
import { resolveBaseUrl } from "../../../../lib/config.js";
import { exchangeCode } from "../../../../lib/oauth.js";
import {
  passwordGateEnabled,
  readSessionCookie,
  selfHostIdentity,
} from "../../../../lib/password-auth.js";

export const dynamic = "force-dynamic";

async function homeBase(request, redirectUri) {
  if (redirectUri) {
    return redirectUri.replace(/\/api\/auth\/callback\/?$/, "");
  }
  try {
    return await resolveBaseUrl(request);
  } catch {
    const configured = process.env.APP_BASE_URL?.trim();
    if (configured) return configured.replace(/\/$/, "");
    return new URL(request.url).origin;
  }
}

async function resolveViewer(request) {
  if (passwordGateEnabled()) {
    const session = readSessionCookie(request);
    if (session) return selfHostIdentity(session);
  }
  const identity = await getIdentity(request);
  if (identity.verified && identity.kind !== "key" && !identity.simulated) {
    return identity;
  }
  return null;
}

export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  let base;
  try {
    base = await resolveBaseUrl(request);
  } catch {
    base = process.env.APP_BASE_URL?.trim()?.replace(/\/$/, "") || "";
  }

  const redirectError = async (reason) => {
    const target = base || (await homeBase(request, null));
    return Response.redirect(
      `${target}/?auth=error&reason=${encodeURIComponent(reason)}`,
      302,
    );
  };

  if (oauthError) return await redirectError(oauthError);
  if (!code || !state) return await redirectError("missing_code");

  const viewer = await resolveViewer(request);
  if (!viewer) return await redirectError("private_login_required");

  try {
    const result = await exchangeCode(request, {
      code,
      state,
      expectedViewerSub: viewer.sub,
    });
    const target = await homeBase(request, result.redirectUri);
    return Response.redirect(`${target}/?auth=ok`, 302);
  } catch (err) {
    const target = base || (await homeBase(request, null));
    return Response.redirect(
      `${target}/?auth=error&reason=${encodeURIComponent(err.message || "exchange_failed")}`,
      302,
    );
  }
}
