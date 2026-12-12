import { randomUUID } from "node:crypto";
import { COST, TARGET_USER_ID, isLiveDeleteEnabled } from "./config.js";
import { sql } from "./db.js";
import { xFetch } from "./x-api.js";

function nowIso() {
  return new Date().toISOString();
}

export async function createJob(viewerSub, payload) {
  const id = randomUUID();
  const previewOnly = payload.previewOnly !== false;
  const selectedIds = Array.isArray(payload.selectedIds) ? payload.selectedIds : [];
  const categories = payload.categories || {
    originals: true,
    replies: true,
    reposts: true,
    likes: true,
    ghosts: true,
  };

  const estimated =
    payload.estimatedCostUsd != null
      ? Number(payload.estimatedCostUsd)
      : Number((selectedIds.length * COST.interactionDelete).toFixed(2));

  await sql(
    `insert into clean_jobs (
       id, viewer_sub, mode, preview_only, status, selected_ids, categories,
       progress, results, confirm_spend, estimated_cost_usd, created_at, updated_at
     ) values ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11,now(),now())`,
    [
      id,
      viewerSub,
      payload.mode || "selected",
      previewOnly,
      previewOnly ? "preview_ready" : "queued",
      JSON.stringify(selectedIds),
      JSON.stringify(categories),
      JSON.stringify({
        total: selectedIds.length,
        done: 0,
        ok: 0,
        failed: 0,
        skipped: 0,
        current: null,
      }),
      JSON.stringify({ items: [] }),
      Boolean(payload.confirmSpend),
      estimated,
    ],
  );

  return getJob(id, viewerSub);
}

export async function getJob(id, viewerSub) {
  const rows = await sql(
    "select * from clean_jobs where id = $1 and viewer_sub = $2",
    [id, viewerSub],
  );
  return rows[0] || null;
}

export async function updateJob(id, patch) {
  const current = (await sql("select * from clean_jobs where id = $1", [id]))[0];
  if (!current) return null;

  const next = {
    status: patch.status ?? current.status,
    progress: patch.progress ?? current.progress,
    results: patch.results ?? current.results,
    error: patch.error !== undefined ? patch.error : current.error,
  };

  await sql(
    `update clean_jobs set
       status = $2,
       progress = $3::jsonb,
       results = $4::jsonb,
       error = $5,
       updated_at = now()
     where id = $1`,
    [
      id,
      next.status,
      JSON.stringify(next.progress),
      JSON.stringify(next.results),
      next.error,
    ],
  );

  return (await sql("select * from clean_jobs where id = $1", [id]))[0];
}

/**
 * Resolve actionable units from inventory + selection.
 * Reposts unrepost via sourceTweetId; likes unlike; posts/replies/ghosts delete.
 */
export function planActions(inventory, { selectedIds, categories, mode }) {
  const all = [];
  const push = (item, action) => {
    all.push({
      id: item.id,
      action,
      text: item.text,
      category: item.category,
      sourceTweetId: item.sourceTweetId || null,
      url: item.url,
    });
  };

  const allow = (key) => categories?.[key] !== false;
  if (allow("originals")) inventory.items.originals.forEach((i) => push(i, "delete_post"));
  if (allow("replies")) inventory.items.replies.forEach((i) => push(i, "delete_post"));
  if (allow("reposts")) inventory.items.reposts.forEach((i) => push(i, "unrepost"));
  if (allow("likes")) inventory.items.likes.forEach((i) => push(i, "unlike"));
  if (allow("ghosts")) inventory.items.ghostCandidates.forEach((i) => push(i, "delete_post"));

  if (mode === "all") return all;

  const selected = new Set(selectedIds || []);
  return all.filter((a) => selected.has(a.id));
}

async function executeAction(accessToken, userId, unit) {
  if (unit.action === "delete_post") {
    await xFetch(accessToken, `/2/tweets/${unit.id}`, { method: "DELETE" });
    return { ok: true, detail: "deleted" };
  }
  if (unit.action === "unlike") {
    await xFetch(accessToken, `/2/users/${userId}/likes/${unit.id}`, { method: "DELETE" });
    return { ok: true, detail: "unliked" };
  }
  if (unit.action === "unrepost") {
    const source = unit.sourceTweetId || unit.id;
    await xFetch(accessToken, `/2/users/${userId}/retweets/${source}`, { method: "DELETE" });
    return { ok: true, detail: "unreposted" };
  }
  return { ok: false, detail: "unknown_action" };
}

export async function runJob({
  jobId,
  viewerSub,
  accessToken,
  userId,
  inventory,
  demo,
  resume = false,
}) {
  const job = await getJob(jobId, viewerSub);
  if (!job) throw new Error("Job not found");

  if (!job.preview_only && !job.confirm_spend) {
    await updateJob(jobId, {
      status: "blocked",
      error: "الحذف الفعلي يتطلب confirmSpend=true بعد الموافقة على تكلفة API.",
    });
    return getJob(jobId, viewerSub);
  }

  if (!job.preview_only && !(await isLiveDeleteEnabled())) {
    await updateJob(jobId, {
      status: "blocked",
      error: "LIVE_DELETES_ENABLED مقفل — لن يُنفَّذ أي حذف حقيقي.",
    });
    return getJob(jobId, viewerSub);
  }

  if (!job.preview_only && !demo && String(userId) !== TARGET_USER_ID) {
    await updateJob(jobId, {
      status: "blocked",
      error: "معرّف المستخدم لا يطابق الحساب المملوك @c2shm7.",
    });
    return getJob(jobId, viewerSub);
  }

  const selectedIds = job.selected_ids || [];
  const categories = job.categories || {};
  const plan = planActions(inventory, {
    selectedIds,
    categories,
    mode: job.mode,
  });

  if (job.preview_only) {
    await updateJob(jobId, {
      status: "preview_ready",
      progress: {
        total: plan.length,
        done: 0,
        ok: 0,
        failed: 0,
        skipped: 0,
        current: null,
        estimatedCostUsd: Number((plan.length * COST.interactionDelete).toFixed(2)),
      },
      results: {
        items: plan.map((p) => ({ ...p, status: "preview" })),
        previewOnly: true,
        generatedAt: nowIso(),
      },
    });
    return getJob(jobId, viewerSub);
  }

  // Resume: keep prior ok/skipped results so we do not re-call paid delete APIs.
  const priorItems = resume && Array.isArray(job.results?.items) ? job.results.items : [];
  const alreadyDone = new Set(
    priorItems
      .filter((i) => i.status === "ok" || i.status === "skipped" || i.status === "simulated_ok")
      .map((i) => i.id),
  );

  const results = priorItems.filter((i) => alreadyDone.has(i.id));
  let ok = results.filter((i) => i.status === "ok" || i.status === "simulated_ok").length;
  let failed = priorItems.filter((i) => i.status === "failed").length;
  let skipped = results.filter((i) => i.status === "skipped").length;
  const startedAt = job.results?.startedAt || nowIso();
  const totalUnits = Math.max(
    selectedIds.length || 0,
    plan.length + alreadyDone.size,
    plan.length,
  );

  await updateJob(jobId, {
    status: "running",
    progress: {
      total: totalUnits,
      done: ok + failed + skipped,
      ok,
      failed,
      skipped,
      current: null,
      resumedFrom: alreadyDone.size,
    },
    results: { items: results, startedAt, resumed: Boolean(resume && alreadyDone.size) },
  });

  for (let i = 0; i < plan.length; i += 1) {
    const unit = plan[i];
    if (alreadyDone.has(unit.id)) continue;

    await updateJob(jobId, {
      status: "running",
      progress: {
        total: totalUnits,
        done: ok + failed + skipped,
        ok,
        failed,
        skipped,
        current: unit.id,
      },
    });

    try {
      if (demo) {
        results.push({ ...unit, status: "simulated_ok", detail: "demo" });
        ok += 1;
      } else {
        const outcome = await executeAction(accessToken, userId, unit);
        results.push({ ...unit, status: "ok", detail: outcome.detail });
        ok += 1;
      }
    } catch (error) {
      const status = error?.status;
      if (status === 404) {
        // Already gone — do not treat as a new billable success path.
        results.push({ ...unit, status: "skipped", detail: "not_found" });
        skipped += 1;
      } else if (status === 402) {
        results.push({
          ...unit,
          status: "failed",
          detail: "payment_required_or_out_of_credits",
        });
        failed += 1;
        await updateJob(jobId, {
          status: "paused_credits",
          progress: {
            total: plan.length,
            done: ok + failed + skipped,
            ok,
            failed,
            skipped,
            current: unit.id,
          },
          results: { items: results, startedAt, pausedAt: nowIso() },
          error: "X API returned 402 — out of credits or payment required. Progress saved; resume after topping up.",
        });
        return getJob(jobId, viewerSub);
      } else {
        results.push({
          ...unit,
          status: "failed",
          detail: error.message || "error",
        });
        failed += 1;
      }
    }

    await updateJob(jobId, {
      status: "running",
      progress: {
        total: totalUnits,
        done: ok + failed + skipped,
        ok,
        failed,
        skipped,
        current: unit.id,
      },
      results: { items: results, startedAt },
    });
  }

  await updateJob(jobId, {
    status: failed && !ok ? "failed" : "completed",
    progress: {
      total: totalUnits,
      done: ok + failed + skipped,
      ok,
      failed,
      skipped,
      current: null,
    },
    results: {
      items: results,
      finishedAt: nowIso(),
      demo: Boolean(demo),
    },
    error: failed ? `${failed} فشلت` : null,
  });

  return getJob(jobId, viewerSub);
}
