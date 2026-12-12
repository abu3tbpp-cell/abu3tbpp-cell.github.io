import { hasXCredentials, isPaidApiEnabled } from "../../../lib/config.js";
import { json, requireViewer } from "../../../lib/http.js";
import { verifyRemaining } from "../../../lib/inventory.js";
import { getValidAccessToken } from "../../../lib/oauth.js";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  try {
    const session =
      hasXCredentials() && isPaidApiEnabled()
        ? await getValidAccessToken(identity.sub)
        : null;
    const report = await verifyRemaining(session?.access_token || null);
    return json(report);
  } catch (err) {
    return json({ error: err.message || "verify_failed" }, 500);
  }
}
