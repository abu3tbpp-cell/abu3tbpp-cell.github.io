import { hasXCredentials, isPaidApiEnabled } from "../../../lib/config.js";
import { json, requireViewer } from "../../../lib/http.js";
import { fetchInventory } from "../../../lib/inventory.js";
import { getValidAccessToken } from "../../../lib/oauth.js";
import { buildRetrievalPlan } from "../../../lib/retrieval-plan.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  const url = new URL(request.url);
  const confirmPaidReads = url.searchParams.get("confirmPaidReads") === "true";
  // Explicit demo opt-in only — never the default.
  const allowDemo = url.searchParams.get("demo") === "1";

  try {
    const creds = await hasXCredentials();
    const paidOn = await isPaidApiEnabled();
    const session = await getValidAccessToken(identity.sub);
    const plan = buildRetrievalPlan({
      xConnected: Boolean(session),
      paidApiEnabled: paidOn,
      liveDeletesEnabled: false,
    });

    if (!confirmPaidReads || !paidOn || !creds) {
      const inventory = await fetchInventory(null, {
        blockReason: !creds
          ? "missing_credentials"
          : !paidOn
            ? "paid_reads_locked"
            : "confirm_paid_reads_required",
        blockDetail: !confirmPaidReads
          ? "Live inventory not started: confirmPaidReads was false. The old 7-row list was demo sample data (now disabled)."
          : !paidOn
            ? "Paid inventory reads are locked until you approve the estimated read cost."
            : "Credentials missing.",
      });
      return json({
        ...inventory,
        paidReadsSkipped: true,
        retrievalPlan: plan,
        note: "Demo data disabled. Live fetch requires confirmPaidReads after paid-read unlock; deletes stay locked.",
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

    return json({
      ...inventory,
      retrievalPlan: plan,
      demoDisabled: true,
      allowDemoIgnored: allowDemo ? "demo flag ignored while live path active" : undefined,
    });
  } catch (err) {
    const status = err.status && err.status < 500 ? err.status : 500;
    return json(
      {
        error: "inventory_failed",
        status,
        // Do not leak response bodies that might include tokens.
        hint:
          status === 402 || status === 403
            ? "X API rejected the read — usually missing pay-per-use credits or product access. No deletes were attempted."
            : "Live inventory request failed. Deletes remain locked.",
      },
      status,
    );
  }
}
