import { estimateCleanupCostUsd } from "../../../../lib/config.js";
import { json, requireViewer } from "../../../../lib/http.js";
import { getSettings, mergeSettings } from "../../../../lib/secrets-store.js";

export const dynamic = "force-dynamic";

const KNOWN = { tweetCount: 537, likeCount: 345 };

/**
 * Owner can approve paid inventory/verify reads after seeing cost.
 * Live deletes cannot be enabled here — remains env-gated until final approval.
 */
export async function POST(request) {
  const { error } = await requireViewer(request);
  if (error) return error;

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (body.enableLiveDeletes === true) {
    return json(
      {
        error: "live_deletes_locked",
        message:
          "Live deletes stay locked until you approve the final inventory and cost in a later step.",
      },
      403,
    );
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
      liveDeletesEnabled: false,
      settings: {
        paidApiApproved: settings.paidApiApproved,
        paidApiApprovedAt: settings.paidApiApprovedAt,
      },
      note: "Paid inventory/verify reads unlocked. Live deletes remain locked.",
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
  return json({
    paidApiApproved: settings.paidApiApproved === true,
    liveDeletesEnabled: false,
  });
}
