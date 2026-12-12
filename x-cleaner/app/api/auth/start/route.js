import { hasXCredentials } from "../../../../lib/config.js";
import { json, requireViewer } from "../../../../lib/http.js";
import { beginOAuth } from "../../../../lib/oauth.js";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  if (!(await hasXCredentials())) {
    return json(
      {
        error: "missing_credentials",
        message:
          "Save X_CLIENT_ID (and X_CLIENT_SECRET if confidential) in the in-app encrypted credentials form, register the callback URL in developer.x.com, then retry Connect X Account.",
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
