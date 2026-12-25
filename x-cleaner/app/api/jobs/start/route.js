import { createJob, planActions, runJob } from "../../../../lib/cleaner.js";
import {
  COST,
  TARGET_USER_ID,
  hasXCredentials,
  isLiveDeleteEnabled,
  isPaidApiEnabled,
} from "../../../../lib/config.js";
import { json, requireViewer } from "../../../../lib/http.js";
import { getCachedInventory } from "../../../../lib/inventory-cache.js";
import { fetchInventory } from "../../../../lib/inventory.js";
import {
  enqueueJob,
  findActiveDeleteJob,
  isJobWorkerActive,
} from "../../../../lib/job-runner.js";
import { getValidAccessToken } from "../../../../lib/oauth.js";
import { xFetch } from "../../../../lib/x-api.js";

export const dynamic = "force-dynamic";

const DELETE_PHRASE = "DELETE ALL";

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

  if (!previewOnly && String(body.confirmPhrase || "").trim() !== DELETE_PHRASE) {
    return json(
      {
        error: "confirm_phrase_required",
        message: `Type confirmPhrase exactly: ${DELETE_PHRASE}`,
        requiredPhrase: DELETE_PHRASE,
      },
      400,
    );
  }

  if (!previewOnly && !(await isLiveDeleteEnabled())) {
    return json(
      {
        error: "live_deletes_locked",
        message:
          "Final delete controls are not armed yet. Arm them after reviewing inventory and cost.",
      },
      403,
    );
  }

  try {
    // If a delete job is already active, return it — never start a duplicate.
    if (!previewOnly) {
      const active = await findActiveDeleteJob(identity.sub);
      if (active) {
        if (!isJobWorkerActive(active.id)) {
          enqueueJob(active.id, identity.sub);
        }
        return json({
          job: active,
          resumed: true,
          duplicatePrevented: true,
          planCount: active.progress?.total || 0,
          estimatedCostUsd: Number(active.estimated_cost_usd || 0),
          previewOnly: false,
          executed: true,
          note: "An active delete job was already running/stuck; resumed worker and returned live progress. No second job started.",
        });
      }
    }

    let inventory = await getCachedInventory(identity.sub);
    let session = null;

    // Load existing session whenever live work is requested — do not require
    // re-saving client credentials if a valid OAuth session is already stored.
    if (!previewOnly || body.confirmPaidReads === true) {
      if (await isPaidApiEnabled()) {
        try {
          session = await getValidAccessToken(identity.sub);
        } catch {
          session = null;
        }
      }
    }

    if (!inventory || inventory.liveBlocked) {
      const token =
        session?.access_token && body.confirmPaidReads === true
          ? session.access_token
          : null;
      inventory = await fetchInventory(token, {
        blockReason: "inventory_required",
        blockDetail:
          "No cached inventory. Run a confirmed live inventory first (avoid re-billing when cache exists).",
      });
    }

    if (inventory.liveBlocked || inventory.sampleData) {
      return json(
        {
          error: "live_inventory_required",
          message: "Final preview/delete requires the cached live inventory.",
        },
        400,
      );
    }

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

    let creditBudget = null;
    let creditSnapshot = null;

    if (!previewOnly) {
      // Prefer an existing valid OAuth session; only demand client credentials when no session.
      if (!session) {
        try {
          session = await getValidAccessToken(identity.sub);
        } catch {
          session = null;
        }
      }
      if (!session?.access_token) {
        if (!(await hasXCredentials())) {
          return json(
            {
              error: "credentials_required",
              message:
                "No active X session. Save X_CLIENT_ID / X_CLIENT_SECRET and Connect X before Delete all.",
            },
            401,
          );
        }
        return json(
          {
            error: "oauth_required",
            message: "X session expired. Reconnect @c2shm7 before deleting. No delete job started.",
          },
          401,
        );
      }
      if (String(session.x_user_id) !== TARGET_USER_ID) {
        return json({ error: "wrong_account", message: "Connected account is not @c2shm7." }, 403);
      }

      try {
        const { data } = await xFetch(session.access_token, "/2/usage/credits");
        const row = data?.data || data || {};
        const total = Number(row.total_balance);
        const prepaid = Number(row.prepaid_balance);
        const free = Number(row.free_balance);
        const totalBalance = Number.isFinite(total)
          ? total
          : Math.max(
              0,
              (Number.isFinite(prepaid) ? prepaid : 0) + (Number.isFinite(free) ? free : 0),
            );
        creditSnapshot = {
          totalBalanceUsd: totalBalance,
          prepaidBalanceUsd: Number.isFinite(prepaid) ? prepaid : null,
          freeBalanceUsd: Number.isFinite(free) ? free : null,
        };
        creditBudget = Math.floor(totalBalance / COST.interactionDelete);
        if (creditBudget <= 0) {
          return json(
            {
              error: "insufficient_credits",
              message: `Prepaid balance $${totalBalance.toFixed(2)} cannot fund any Interaction Deletes at $${COST.interactionDelete}. Top up credits before resuming.`,
              credits: creditSnapshot,
              planCount: plan.length,
              estimatedCostUsd,
            },
            402,
          );
        }
      } catch (err) {
        // If credits cannot be read, proceed and rely on HTTP 402 pause mid-job.
        creditSnapshot = {
          available: false,
          reason: err?.message || "credits_unreadable",
          status: err?.status || 0,
        };
      }
    }

    const job = await createJob(identity.sub, {
      mode,
      previewOnly,
      selectedIds: plan.map((p) => p.id),
      categories,
      confirmSpend: previewOnly ? false : confirmSpend,
      estimatedCostUsd,
      creditBudget,
    });

    if (previewOnly) {
      const finished = await runJob({
        jobId: job.id,
        viewerSub: identity.sub,
        accessToken: session?.access_token || null,
        userId: session?.x_user_id || inventory.profile?.id || TARGET_USER_ID,
        inventory,
        demo: false,
      });
      return json({
        job: finished,
        estimatedCostUsd,
        planCount: plan.length,
        fromCache: Boolean(inventory.fromCache || inventory.cachedAt),
        previewOnly: true,
        executed: false,
      });
    }

    // Live delete: queue background worker and return immediately for progress polling.
    // Never return preview_ready from this path — client polls /api/jobs/:id.
    await updateJobQueued(job.id);
    enqueueJob(job.id, identity.sub);

    const started = await getJobFresh(job.id, identity.sub);
    return json({
      job: started,
      estimatedCostUsd,
      planCount: plan.length,
      fromCache: Boolean(inventory.fromCache || inventory.cachedAt),
      previewOnly: false,
      executed: true,
      async: true,
      pollUrl: `/api/jobs/${job.id}`,
      credits: creditSnapshot,
      creditBudget,
      note:
        creditBudget != null
          ? `Delete job running. Soft credit cap ${creditBudget} Interaction Deletes from live prepaid balance; pauses before overspend. Known-deleted ids are skipped.`
          : "Delete job running in background. Poll pollUrl for live progress. Pauses on HTTP 402 if credits run out.",
      preservation: {
        account: true,
        profile: true,
        deactivation: false,
      },
    });
  } catch (err) {
    return json({ error: err.message || "job_failed" }, 500);
  }
}

async function updateJobQueued(id) {
  const { updateJob } = await import("../../../../lib/cleaner.js");
  await updateJob(id, { status: "queued" });
}

async function getJobFresh(id, viewerSub) {
  const { getJob } = await import("../../../../lib/cleaner.js");
  return getJob(id, viewerSub);
}
