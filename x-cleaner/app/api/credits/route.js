import { json, requireViewer } from "../../../lib/http.js";
import { getCachedInventory } from "../../../lib/inventory-cache.js";
import { COST } from "../../../lib/config.js";
import { getValidAccessToken } from "../../../lib/oauth.js";
import { xFetch } from "../../../lib/x-api.js";

export const dynamic = "force-dynamic";

/**
 * Report spend estimates from cached inventory and live prepaid balance when readable.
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

  let balance = {
    available: false,
    reason: "oauth_required",
    detail: "Connect @c2shm7 to read prepaid credit balance.",
    consoleUrl: "https://developer.x.com",
  };

  try {
    const session = await getValidAccessToken(identity.sub);
    if (session?.access_token) {
      const { data } = await xFetch(session.access_token, "/2/usage/credits");
      const row = data?.data || data || {};
      const total = Number(row.total_balance);
      const prepaid = Number(row.prepaid_balance);
      const free = Number(row.free_balance);
      const totalBalance = Number.isFinite(total)
        ? total
        : Math.max(0, (Number.isFinite(prepaid) ? prepaid : 0) + (Number.isFinite(free) ? free : 0));
      const affordableDeletes = Math.floor(totalBalance / COST.interactionDelete);
      balance = {
        available: true,
        totalBalanceUsd: totalBalance,
        prepaidBalanceUsd: Number.isFinite(prepaid) ? prepaid : null,
        freeBalanceUsd: Number.isFinite(free) ? free : null,
        affordableDeletes,
        remainingDeleteUnits: deleteUnits,
        shortfallUsd: Number(Math.max(0, deleteCostUsd - totalBalance).toFixed(2)),
        raw: row,
      };
    }
  } catch (err) {
    balance = {
      available: false,
      reason: err?.status === 403 ? "billing_scope_missing" : "credits_fetch_failed",
      detail: err?.message || "Could not read /2/usage/credits",
      status: err?.status || 0,
      consoleUrl: "https://developer.x.com",
    };
  }

  return json({
    balance,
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
