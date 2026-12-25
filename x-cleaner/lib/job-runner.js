import { getJob, runJob, updateJob } from "./cleaner.js";
import { getCachedInventory, saveInventoryCache } from "./inventory-cache.js";
import { getValidAccessToken } from "./oauth.js";
import { TARGET_USER_ID } from "./config.js";

const running = new Set();

/**
 * Start processing without blocking the HTTP response.
 * Safe to call again for the same id — only one worker runs at a time.
 */
export function enqueueJob(jobId, viewerSub) {
  if (running.has(jobId)) {
    return { queued: false, reason: "already_running" };
  }
  running.add(jobId);
  setImmediate(() => {
    processJob(jobId, viewerSub)
      .catch(async (err) => {
        try {
          await updateJob(jobId, {
            status: "failed",
            error: err.message || "job_worker_failed",
          });
        } catch {
          // ignore
        }
      })
      .finally(() => {
        running.delete(jobId);
      });
  });
  return { queued: true };
}

export function isJobWorkerActive(jobId) {
  return running.has(jobId);
}

async function processJob(jobId, viewerSub) {
  const job = await getJob(jobId, viewerSub);
  if (!job) return;
  if (job.preview_only) {
    // Preview is sync and already finished in create path.
    return;
  }
  if (job.status === "completed" || job.status === "cancelled") return;

  const session = await getValidAccessToken(viewerSub);
  if (!session?.access_token) {
    await updateJob(jobId, {
      status: "failed",
      error: "oauth_required_during_job",
    });
    return;
  }
  if (String(session.x_user_id) !== TARGET_USER_ID) {
    await updateJob(jobId, {
      status: "failed",
      error: "wrong_account_during_job",
    });
    return;
  }

  let inventory = await getCachedInventory(viewerSub);
  if (!inventory || inventory.liveBlocked) {
    await updateJob(jobId, {
      status: "failed",
      error: "inventory_cache_missing",
    });
    return;
  }

  const finished = await runJob({
    jobId,
    viewerSub,
    accessToken: session.access_token,
    userId: session.x_user_id,
    inventory,
    demo: false,
    resume: true,
    refreshAccessToken: async () => getValidAccessToken(viewerSub),
  });

  // Prune successfully deleted units from cache so retries don't re-bill.
  if (finished?.results?.items?.length) {
    const doneIds = new Set(
      finished.results.items
        .filter((i) => i.status === "ok" || i.status === "skipped")
        .map((i) => i.id),
    );
    if (doneIds.size) {
      const next = {
        ...inventory,
        items: {
          originals: (inventory.items.originals || []).filter((i) => !doneIds.has(i.id)),
          replies: (inventory.items.replies || []).filter((i) => !doneIds.has(i.id)),
          reposts: (inventory.items.reposts || []).filter((i) => !doneIds.has(i.id)),
          likes: (inventory.items.likes || []).filter((i) => !doneIds.has(i.id)),
          ghostCandidates: (inventory.items.ghostCandidates || []).filter(
            (i) => !doneIds.has(i.id),
          ),
        },
      };
      const counts = {
        originals: next.items.originals.length,
        replies: next.items.replies.length,
        reposts: next.items.reposts.length,
        likes: next.items.likes.length,
        ghostCandidates: next.items.ghostCandidates.length,
      };
      next.counts = { ...(inventory.counts || {}), ...counts };
      await saveInventoryCache(viewerSub, next);
    }
  }

  return finished;
}

export async function findActiveDeleteJob(viewerSub) {
  const { listJobs } = await import("./file-store.js");
  const rows = (await listJobs())
    .filter(
      (j) =>
        j.viewer_sub === viewerSub &&
        !j.preview_only &&
        ["queued", "running", "paused_credits", "paused_auth", "paused_rate_limit"].includes(
          j.status,
        ),
    )
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return rows[0] || null;
}
