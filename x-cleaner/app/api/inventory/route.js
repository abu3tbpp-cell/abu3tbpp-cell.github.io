import { hasXCredentials, isLiveDeleteEnabled, isPaidApiEnabled } from "../../../lib/config.js";
import { json, requireViewer } from "../../../lib/http.js";
import {
  getCachedInventory,
  saveInventoryCache,
} from "../../../lib/inventory-cache.js";
import { fetchInventory } from "../../../lib/inventory.js";
import { getValidAccessToken } from "../../../lib/oauth.js";
import { buildRetrievalPlan } from "../../../lib/retrieval-plan.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  const url = new URL(request.url);
  const confirmPaidReads = url.searchParams.get("confirmPaidReads") === "true";
  const forceRefresh = url.searchParams.get("forceRefresh") === "true";
  const allowDemo = url.searchParams.get("demo") === "1";

  try {
    const creds = await hasXCredentials();
    const paidOn = await isPaidApiEnabled();
    const liveOn = await isLiveDeleteEnabled();
    const session = await getValidAccessToken(identity.sub);
    const plan = buildRetrievalPlan({
      xConnected: Boolean(session),
      paidApiEnabled: paidOn,
      liveDeletesEnabled: liveOn,
    });

    // Prefer cache whenever present so Safari retries do not re-bill Owned Reads.
    if (!forceRefresh) {
      const cached = await getCachedInventory(identity.sub);
      if (cached && !cached.liveBlocked) {
        return json({
          ...cached,
          fromCache: true,
          demoDisabled: true,
          liveDeletesEnabled: liveOn,
          retrievalPlan: plan,
          note: "Served from server inventory cache — no new X API read charges for this response.",
        });
      }
    }

    if (!confirmPaidReads || !paidOn || !creds) {
      const inventory = await fetchInventory(null, {
        blockReason: !creds
          ? "missing_credentials"
          : !paidOn
            ? "paid_reads_locked"
            : "confirm_paid_reads_required",
        blockDetail: !confirmPaidReads
          ? "Live inventory not started: confirmPaidReads was false."
          : !paidOn
            ? "Paid inventory reads are locked until you approve the estimated read cost."
            : "Credentials missing.",
      });
      return json({
        ...inventory,
        paidReadsSkipped: true,
        retrievalPlan: plan,
        note: "Demo data disabled. Live fetch requires confirmPaidReads; deletes stay locked.",
      });
    }

    if (!session?.access_token) {
      const inventory = await fetchInventory(null, {
        blockReason: "oauth_required",
        blockDetail: "Connect X Account as @c2shm7 before live inventory.",
      });
      return json({ ...inventory, retrievalPlan: plan }, 400);
    }

    const inventory = await fetchInventory(session.access_token, {
      maxPostPages: plan.pagination.maxPostPages,
      maxLikePages: plan.pagination.maxLikePages,
      maxArchivePages: plan.pagination.maxArchivePages,
    });

    await saveInventoryCache(identity.sub, inventory);

    return json({
      ...inventory,
      fromCache: false,
      retrievalPlan: plan,
      demoDisabled: true,
      liveDeletesEnabled: liveOn,
      allowDemoIgnored: allowDemo ? "demo flag ignored while live path active" : undefined,
      note: "Live inventory stored in server cache. Later loads reuse cache unless forceRefresh=true.",
    });
  } catch (err) {
    // On failure, still try to return any prior successful cache instead of a bare error.
    const cached = await getCachedInventory(identity.sub).catch(() => null);
    if (cached && !cached.liveBlocked) {
      return json({
        ...cached,
        fromCache: true,
        staleFallback: true,
        liveFetchError: err.status || 500,
        note: "Live refresh failed; returned last successful cached inventory. No deletes ran.",
        retrievalPlan: buildRetrievalPlan({
          xConnected: true,
          paidApiEnabled: true,
          liveDeletesEnabled: false,
        }),
      });
    }

    const status = err.status && err.status < 500 ? err.status : 500;
    return json(
      {
        error: "inventory_failed",
        status,
        hint:
          status === 402 || status === 403
            ? "X API rejected the read — usually missing pay-per-use credits or product access. No deletes were attempted."
            : "Live inventory request failed (often a proxy timeout returning HTML). Deletes remain locked. Retry to use cache if a prior run succeeded.",
      },
      status,
    );
  }
}
