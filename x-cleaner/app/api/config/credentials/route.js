import { resolveBaseUrl } from "../../../../lib/config.js";
import { json, requireViewer } from "../../../../lib/http.js";
import {
  clearOAuthCredentials,
  getCredentialStatus,
  mergeSettings,
  saveOAuthCredentials,
} from "../../../../lib/secrets-store.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { error } = await requireViewer(request);
  if (error) return error;

  const status = await getCredentialStatus();
  let baseUrl = "";
  try {
    baseUrl = await resolveBaseUrl(request);
  } catch {
    baseUrl = "";
  }

  return json({
    ...status,
    callbackUrl: baseUrl ? `${baseUrl}/api/auth/callback` : null,
    appBaseUrl: baseUrl || null,
    // Never return client secret or full client id.
  });
}

export async function POST(request) {
  const { error } = await requireViewer(request);
  if (error) return error;

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const clientId = String(body.clientId || "").trim();
  const clientSecret = String(body.clientSecret || "").trim();
  let baseUrl = String(body.appBaseUrl || "").trim().replace(/\/$/, "");

  if (!clientId) {
    return json({ error: "client_id_required" }, 400);
  }

  if (!baseUrl) {
    try {
      baseUrl = await resolveBaseUrl(request);
    } catch {
      baseUrl = "";
    }
  }

  try {
    const status = await saveOAuthCredentials({
      clientId,
      clientSecret,
      baseUrl,
    });
    if (baseUrl) {
      await mergeSettings({ appBaseUrl: baseUrl });
    }
    return json({
      ok: true,
      ...status,
      callbackUrl: baseUrl ? `${baseUrl}/api/auth/callback` : null,
      appBaseUrl: baseUrl || null,
      message:
        "Credentials encrypted server-side. Register the callback URL in developer.x.com, then Connect X Account.",
    });
  } catch (err) {
    const code = err.message || "save_failed";
    const status =
      code === "client_id_required" ||
      code.includes("too_long") ||
      code.includes("encrypt")
        ? 400
        : 500;
    return json({ error: code }, status);
  }
}

export async function DELETE(request) {
  const { error } = await requireViewer(request);
  if (error) return error;
  await clearOAuthCredentials();
  return json({ ok: true, configured: false });
}
