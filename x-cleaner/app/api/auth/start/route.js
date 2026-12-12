import { hasXCredentials } from "../../../../lib/config.js";
import { json, requireViewer } from "../../../../lib/http.js";
import { beginOAuth } from "../../../../lib/oauth.js";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  if (!hasXCredentials()) {
    return json(
      {
        error: "missing_credentials",
        message:
          "Connect X Account needs X_CLIENT_ID in App Secrets (from developer.x.com). Register callback {origin}/api/auth/callback. iOS app sessions cannot be imported.",
      },
      400,
    );
  }

  try {
    const started = await beginOAuth(request, identity.sub);
    return json(started);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}
