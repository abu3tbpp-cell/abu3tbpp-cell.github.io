import { createJob, planActions, runJob } from "../../../../lib/cleaner.js";
import {
  COST,
  hasXCredentials,
  isLiveDeleteEnabled,
  isPaidApiEnabled,
} from "../../../../lib/config.js";
import { json, requireViewer } from "../../../../lib/http.js";
import { fetchInventory } from "../../../../lib/inventory.js";
import { getValidAccessToken } from "../../../../lib/oauth.js";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const previewOnly = body.previewOnly !== false;
  const confirmSpend = Boolean(body.confirmSpend);
  const mode = body.mode === "all" ? "all" : "selected";

  if (!previewOnly && !confirmSpend) {
    return json(
      {
        error: "confirm_spend_required",
        message:
          "الحذف غير قابل للعكس ويستهلك أرصدة X API. أعد الطلب مع confirmSpend=true بعد الموافقة.",
      },
      400,
    );
  }

  if (!previewOnly && !(await isLiveDeleteEnabled())) {
    return json(
      {
        error: "live_deletes_locked",
        message:
          "الحذف الحقيقي مقفل حتى موافقتك النهائية على الجرد والتكلفة.",
      },
      403,
    );
  }

  try {
    const confirmPaidReads = body.confirmPaidReads === true;
    const mayUseLive =
      (await hasXCredentials()) &&
      (await isPaidApiEnabled()) &&
      confirmPaidReads
        ? await getValidAccessToken(identity.sub)
        : null;
    const session = mayUseLive;
    const demo = !session;
    const inventory = await fetchInventory(session?.access_token || null, {
      blockReason: demo ? "preview_without_live_inventory" : undefined,
      blockDetail: demo
        ? "Preview used empty inventory (demo disabled). Unlock paid reads and confirmPaidReads for a live plan."
        : undefined,
    });

    const categories = body.categories || {
      originals: true,
      replies: true,
      reposts: true,
      likes: true,
      ghosts: true,
    };

    const plan = planActions(inventory, {
      selectedIds: body.selectedIds || [],
      categories,
      mode,
    });

    if (!plan.length) {
      return json({ error: "empty_selection", message: "لا توجد عناصر للتنفيذ." }, 400);
    }

    const estimatedCostUsd = Number((plan.length * COST.interactionDelete).toFixed(2));

    const job = await createJob(identity.sub, {
      mode,
      previewOnly,
      selectedIds: plan.map((p) => p.id),
      categories,
      confirmSpend,
      estimatedCostUsd,
    });

    const finished = await runJob({
      jobId: job.id,
      viewerSub: identity.sub,
      accessToken: session?.access_token || null,
      userId: session?.x_user_id || inventory.profile.id,
      inventory,
      demo,
    });

    return json({
      job: finished,
      estimatedCostUsd,
      demo,
      planCount: plan.length,
    });
  } catch (err) {
    return json({ error: err.message || "job_failed" }, 500);
  }
}
