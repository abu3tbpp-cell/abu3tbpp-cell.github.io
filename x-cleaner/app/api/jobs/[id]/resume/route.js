import { getJob } from "../../../../../lib/cleaner.js";
import { json, requireViewer } from "../../../../../lib/http.js";
import { enqueueJob, isJobWorkerActive } from "../../../../../lib/job-runner.js";

export const dynamic = "force-dynamic";

/**
 * Resume a stuck/paused delete job without re-creating it (avoids duplicate charges).
 */
export async function POST(request, context) {
  const { identity, error } = await requireViewer(request);
  if (error) return error;

  const { id } = await context.params;
  const job = await getJob(id, identity.sub);
  if (!job) return json({ error: "not_found" }, 404);
  if (job.preview_only) {
    return json({ error: "preview_job", message: "Preview jobs cannot be resumed as deletes." }, 400);
  }

  if (["completed", "cancelled"].includes(job.status)) {
    return json({ job, resumed: false, note: "Job already finished." });
  }

  // Clear transient pause locks so the worker can continue.
  if (["paused_credits", "paused_auth", "paused_rate_limit", "running"].includes(job.status)) {
    const { updateJob } = await import("../../../../../lib/cleaner.js");
    await updateJob(id, { status: "queued", error: null });
  }

  const active = isJobWorkerActive(id);
  if (!active) enqueueJob(id, identity.sub);

  return json({
    job: await getJob(id, identity.sub),
    resumed: true,
    workerWasActive: active,
    pollUrl: `/api/jobs/${id}`,
    note: "Worker enqueued. Already-ok items are skipped to prevent duplicate Interaction Delete charges.",
  });
}
