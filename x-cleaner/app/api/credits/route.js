import { json, requireViewer } from "../../../lib/http.js";
import { getCachedInventory } from "../../../lib/inventory-cache.js";
import { COST } from "../../../lib/config.js";

export const dynamic = "force-dynamic";

/**
 * Report spend estimates from cached inventory.
 * Live developer credit balance requires developer.billing.* scope on the
 * X developer token — the app OAuth scopes do not include billing.
 */
export async function GET(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  const cached = await getCachedInventory(identity.sub);
  const items = cached?.items || {};
  const units = {
    originals: items.originals?.length || 0,
    replies: items.replies?.length || 0,
    reposts: items.reposts?.length || 0,
    likes: items.likes?.length || 0,
    ghosts: items.ghostCandidates?.length || 0,
  };
  const deleteUnits =
    units.originals + units.replies + units.reposts + units.likes + units.ghosts;
  const deleteCostUsd = Number((deleteUnits * COST.interactionDelete).toFixed(2));

  return json({
    balance: {
      available: false,
      reason: "billing_scope_missing",
      detail:
        "X GET usage credits requires developer.billing.write on the developer platform token. This cleaner’s user OAuth scopes (tweet/like/users) cannot read prepaid credit balance. Check https://developer.x.com console → pay-per-use credits for the live balance.",
      consoleUrl: "https://developer.x.com",
    },
    inventoryBased: {
      fromCache: Boolean(cached && !cached.liveBlocked),
      units,
      deleteUnits,
      deleteUnitUsd: COST.interactionDelete,
      deleteCostUsd,
      ownedReadUnitUsd: COST.ownedRead,
      note: "Deletion cost is Interaction Delete $0.010 × units. Inventory reads already performed are separate Owned Read charges.",
    },
    preservation: {
      account: "preserved",
      profileFields: "never modified",
      deactivation: "not called",
    },
  });
}
