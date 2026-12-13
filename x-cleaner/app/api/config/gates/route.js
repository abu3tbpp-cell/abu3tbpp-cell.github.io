import {
  estimateCleanupCostUsd,
  isLiveDeleteEnabled,
  isPaidApiEnabled,
} from "../../../../lib/config.js";
import { json, requireViewer } from "../../../../lib/http.js";
import { getCachedInventory } from "../../../../lib/inventory-cache.js";
import { getSettings, mergeSettings } from "../../../../lib/secrets-store.js";

export const dynamic = "force-dynamic";

const KNOWN = { tweetCount: 537, likeCount: 345 };
const ARM_PHRASE = "ENABLE DELETE CONTROLS";

function inventoryDeleteUnits(inventory) {
  const items = inventory?.items || {};
  return (
    (items.originals?.length || 0) +
    (items.replies?.length || 0) +
    (items.reposts?.length || 0) +
    (items.likes?.length || 0) +
    (items.ghostCandidates?.length || 0)
  );
}

/**
 * Owner gates:
 * - paidApiApproved: unlock inventory/verify reads
 * - armLiveDeletes: enable final Delete controls (still requires Delete all + confirmSpend)
 * Never executes deletions by itself.
 */
export async function POST(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (body.armLiveDeletes === true || body.enableLiveDeletes === true) {
    const cached = await getCachedInventory(identity.sub);
    const units = inventoryDeleteUnits(cached);
    if (!cached || units < 1) {
      return json(
        {
          error: "inventory_required",
          message: "Load live inventory successfully before arming delete controls.",
        },
        400,
      );
    }

    const expectedCost = Number((units * 0.01).toFixed(2));
    if (body.confirmInventoryCount !== units) {
      return json(
        {
          error: "inventory_count_mismatch",
          message: `confirmInventoryCount must equal cached inventory (${units}).`,
          units,
          expectedCostUsd: expectedCost,
        },
        400,
      );
    }
    if (Number(body.confirmDeleteCostUsd) !== expectedCost) {
      return json(
        {
          error: "delete_cost_mismatch",
          message: `confirmDeleteCostUsd must equal ${expectedCost}.`,
          units,
          expectedCostUsd: expectedCost,
        },
        400,
      );
    }
    if (body.preserveAccount !== true) {
      return json(
        {
          error: "preserve_account_required",
          message: "Set preserveAccount:true — this app never deactivates or edits profile fields.",
        },
        400,
      );
    }
    if (String(body.confirmPhrase || "").trim() !== ARM_PHRASE) {
      return json(
        {
          error: "confirm_phrase_required",
          message: `Type confirmPhrase exactly: ${ARM_PHRASE}`,
          requiredPhrase: ARM_PHRASE,
        },
        400,
      );
    }

    const settings = await mergeSettings({
      liveDeletesArmed: true,
      liveDeletesArmedAt: new Date().toISOString(),
      liveDeletesArmedUnits: units,
      liveDeletesArmedCostUsd: expectedCost,
      preserveAccount: true,
    });

    return json({
      ok: true,
      liveDeletesEnabled: true,
      armed: true,
      units,
      expectedCostUsd: expectedCost,
      settings: {
        liveDeletesArmed: settings.liveDeletesArmed,
        liveDeletesArmedAt: settings.liveDeletesArmedAt,
        preserveAccount: true,
      },
      note: "Final approval controls armed. No deletion runs until you press Delete all and confirm spend in the UI.",
      preservation: {
        account: true,
        followers: true,
        username: true,
        premiumPlus: true,
        verificationBadge: true,
        profilePicture: true,
        header: true,
        bio: true,
        deactivation: false,
      },
    });
  }

  if (body.armLiveDeletes === false || body.enableLiveDeletes === false) {
    const settings = await mergeSettings({
      liveDeletesArmed: false,
      liveDeletesArmedAt: null,
    });
    return json({
      ok: true,
      liveDeletesEnabled: false,
      armed: false,
      settings,
    });
  }

  if (body.paidApiApproved === true) {
    if (body.confirmCost !== true) {
      return json(
        {
          error: "confirm_cost_required",
          message: "Set confirmCost:true after reviewing the estimated read cost.",
          estimate: estimateCleanupCostUsd({
            posts: KNOWN.tweetCount,
            likes: KNOWN.likeCount,
          }),
        },
        400,
      );
    }
    const settings = await mergeSettings({
      paidApiApproved: true,
      paidApiApprovedAt: new Date().toISOString(),
    });
    return json({
      ok: true,
      paidApiApproved: true,
      liveDeletesEnabled: await isLiveDeleteEnabled(),
      settings: {
        paidApiApproved: settings.paidApiApproved,
        paidApiApprovedAt: settings.paidApiApprovedAt,
      },
      note: "Paid inventory/verify reads unlocked.",
    });
  }

  if (body.paidApiApproved === false) {
    const settings = await mergeSettings({
      paidApiApproved: false,
      paidApiApprovedAt: null,
    });
    return json({
      ok: true,
      paidApiApproved: false,
      liveDeletesEnabled: false,
      settings,
    });
  }

  const settings = await getSettings();
  const cached = await getCachedInventory(identity.sub);
  const units = inventoryDeleteUnits(cached);
  return json({
    paidApiApproved: settings.paidApiApproved === true || (await isPaidApiEnabled()),
    liveDeletesEnabled: await isLiveDeleteEnabled(),
    liveDeletesArmed: settings.liveDeletesArmed === true,
    cachedUnits: units,
    expectedDeleteCostUsd: Number((units * 0.01).toFixed(2)),
    armPhrase: ARM_PHRASE,
  });
}
