import { hasXCredentials, isPaidApiEnabled } from "../../../lib/config.js";
import { json, requireViewer } from "../../../lib/http.js";
import { fetchInventory } from "../../../lib/inventory.js";
import { getValidAccessToken } from "../../../lib/oauth.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  const url = new URL(request.url);
  const confirmPaidReads = url.searchParams.get("confirmPaidReads") === "true";

  try {
    const creds = await hasXCredentials();
    const paidOn = await isPaidApiEnabled();
    const wantLive = creds && paidOn && confirmPaidReads;
    if (creds && paidOn && !confirmPaidReads) {
      const inventory = await fetchInventory(null);
      return json({
        ...inventory,
        paidReadsSkipped: true,
        note: "Live inventory requires confirmPaidReads=true after you approve paid reads.",
      });
    }

    const session = wantLive
      ? await getValidAccessToken(identity.sub)
      : null;
    const inventory = await fetchInventory(session?.access_token || null, {
      maxPostPages: 40,
      maxLikePages: 40,
      maxArchivePages: 5,
    });
    return json(inventory);
  } catch (err) {
    return json(
      {
        error: "inventory_failed",
        status: err.status && err.status < 500 ? err.status : 500,
      },
      err.status && err.status < 500 ? err.status : 500,
    );
  }
}
