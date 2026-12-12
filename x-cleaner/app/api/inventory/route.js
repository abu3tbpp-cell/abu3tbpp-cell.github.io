import { json, requireViewer } from "../../../lib/http.js";
import { fetchInventory } from "../../../lib/inventory.js";
import { getValidAccessToken } from "../../../lib/oauth.js";
import { hasXCredentials, isPaidApiEnabled } from "../../../lib/config.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  try {
    const session =
      hasXCredentials() && isPaidApiEnabled()
        ? await getValidAccessToken(identity.sub)
        : null;
    const inventory = await fetchInventory(session?.access_token || null);
    return json(inventory);
  } catch (err) {
    return json(
      {
        error: err.message || "inventory_failed",
        status: err.status || 500,
        body: err.body || null,
      },
      err.status && err.status < 500 ? err.status : 500,
    );
  }
}
